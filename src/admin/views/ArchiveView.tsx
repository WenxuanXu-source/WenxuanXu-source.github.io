import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdmin } from '../context';
import { errorMessage } from '../github';
import { ARCHIVE_SITE } from '../sites';
import { ConfirmModal, Modal } from '../ui';
import { useDirty } from '../useDirty';
import { slugify } from '../../lib/url';
import {
  archiveDownloadUrl, archiveSourceUrl, formatArchiveBytes, loadArchiveCatalogue,
  parseArchiveLink, saveArchiveCatalogue, validateArchiveResource,
  type ArchiveCatalogue, type ArchiveResource,
} from '../archive';

interface InternetArchiveFile {
  name?: string;
  format?: string;
  size?: string;
  source?: string;
  private?: string;
  mtime?: string;
}

function textValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(textValue).filter(Boolean).join(', ');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return '';
}

function plainText(value: unknown): string {
  const text = textValue(value);
  if (!text) return '';
  const parsed = new DOMParser().parseFromString(text.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
  return (parsed.body.textContent || '').trim();
}

function emptyResource(collection: string): ArchiveResource {
  return {
    id: `ia-${Date.now().toString(36)}`,
    title: '',
    creator: '',
    description: '',
    collection,
    format: '',
    size: '',
    updated: '',
    file: '',
    source: '',
  };
}

function archiveFileName(value: string): string {
  try {
    return parseArchiveLink(value).fileName;
  } catch {
    return '';
  }
}

export default function ArchiveView() {
  const { notify } = useAdmin();
  const [form, setForm] = useState<ArchiveCatalogue | null>(null);
  const [sha, setSha] = useState('');
  const [canPush, setCanPush] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState('');
  const [newCollection, setNewCollection] = useState('');
  const [editing, setEditing] = useState<{ item: ArchiveResource; isNew: boolean } | null>(null);
  const [archiveFiles, setArchiveFiles] = useState<InternetArchiveFile[]>([]);
  const [fetching, setFetching] = useState(false);
  const [fetchStatus, setFetchStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ArchiveResource | null>(null);

  useDirty(dirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const next = await loadArchiveCatalogue();
      setForm(next.catalogue);
      setSha(next.sha);
      setCanPush(next.canPush);
      setDirty(false);
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!form) return [];
    const term = query.trim().toLowerCase();
    if (!term) return form.resources;
    return form.resources.filter((item) => (
      `${item.title} ${item.creator} ${item.description} ${item.collection}`.toLowerCase().includes(term)
    ));
  }, [form, query]);

  function update(patch: Partial<ArchiveCatalogue>) {
    setForm((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  }

  function reload() {
    if (dirty && !window.confirm('Discard the unpublished Archive changes and reload from GitHub?')) return;
    void load();
  }

  function openEditor(item?: ArchiveResource) {
    if (!form) return;
    if (!item && form.collections.length === 0) {
      notify('Create an Archive folder first.', 'error');
      return;
    }
    setArchiveFiles([]);
    setFetchStatus('');
    setEditing({
      item: item ? structuredClone(item) : emptyResource(form.collections[0].id),
      isNew: !item,
    });
  }

  function changeEditing(patch: Partial<ArchiveResource>) {
    setEditing((current) => (current ? { ...current, item: { ...current.item, ...patch } } : current));
  }

  function applyItem() {
    if (!editing || !form) return;
    const item = {
      ...editing.item,
      title: editing.item.title.trim(),
      creator: editing.item.creator.trim(),
      description: editing.item.description.trim(),
      format: editing.item.format.trim(),
      size: editing.item.size.trim(),
      updated: editing.item.updated.trim(),
      file: editing.item.file.trim(),
      source: editing.item.source.trim(),
    };
    try {
      validateArchiveResource(item, form.collections);
      if (editing.isNew && form.resources.some((existing) => existing.id === item.id)) {
        throw new Error('This resource identifier already exists. Reload and try again.');
      }
      const resources = editing.isNew
        ? [...form.resources, item]
        : form.resources.map((existing) => (existing.id === item.id ? item : existing));
      update({ resources });
      setEditing(null);
      setArchiveFiles([]);
      setFetchStatus('');
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  }

  async function fetchMetadata() {
    if (!editing) return;
    setFetching(true);
    setFetchStatus('Reading Internet Archive metadata…');
    try {
      const parsed = parseArchiveLink(editing.item.source);
      const response = await fetch(`https://archive.org/metadata/${encodeURIComponent(parsed.identifier)}`);
      if (!response.ok) throw new Error(`Internet Archive returned ${response.status}.`);
      const result = await response.json() as {
        error?: unknown;
        metadata?: Record<string, unknown>;
        files?: InternetArchiveFile[];
      };
      if (result.error) throw new Error(textValue(result.error) || 'Internet Archive returned an error.');
      if (!result.metadata || Object.keys(result.metadata).length === 0) {
        throw new Error('No metadata was found for this item.');
      }

      const files = Array.isArray(result.files)
        ? result.files.filter((file) => file.name && file.private !== 'true' && file.source !== 'metadata')
        : [];
      const selected = files.find((file) => file.name === parsed.fileName)
        || files.find((file) => file.source === 'original')
        || files[0];
      const item: ArchiveResource = {
        ...editing.item,
        title: plainText(result.metadata.title) || editing.item.title || parsed.identifier,
        creator: plainText(result.metadata.creator) || editing.item.creator,
        description: plainText(result.metadata.description) || editing.item.description,
        updated: textValue(result.metadata.date || result.metadata.year) || editing.item.updated,
        source: archiveSourceUrl(parsed.identifier),
      };
      if (selected?.name) {
        item.file = archiveDownloadUrl(parsed.identifier, selected.name);
        item.format = selected.format || selected.name.split('.').pop()?.toUpperCase() || '';
        item.size = formatArchiveBytes(selected.size);
        if (!item.updated && selected.mtime) {
          const timestamp = Number(selected.mtime) * 1000;
          if (Number.isFinite(timestamp) && timestamp > 0) item.updated = new Date(timestamp).toISOString().slice(0, 10);
        }
      } else if (parsed.fileName) {
        item.file = archiveDownloadUrl(parsed.identifier, parsed.fileName);
      }
      setEditing({ ...editing, item });
      setArchiveFiles(files);
      setFetchStatus(files.length
        ? `Metadata loaded. ${files.length} downloadable files found; review the details before applying.`
        : 'Metadata loaded. No public files were returned; enter an IA file download URL before applying.');
    } catch (error) {
      setFetchStatus(errorMessage(error));
    } finally {
      setFetching(false);
    }
  }

  function selectFile(fileName: string) {
    if (!editing) return;
    const file = archiveFiles.find((candidate) => candidate.name === fileName);
    if (!file?.name) return;
    try {
      const parsed = parseArchiveLink(editing.item.source);
      changeEditing({
        file: archiveDownloadUrl(parsed.identifier, file.name),
        format: file.format || file.name.split('.').pop()?.toUpperCase() || '',
        size: formatArchiveBytes(file.size),
      });
    } catch (error) {
      setFetchStatus(errorMessage(error));
    }
  }

  function addCollection() {
    if (!form) return;
    const title = newCollection.trim();
    if (!title) return;
    const id = slugify(title) || `folder-${Date.now().toString(36)}`;
    if (form.collections.some((collection) => collection.id === id)) {
      notify('A folder with this identifier already exists.', 'error');
      return;
    }
    update({ collections: [...form.collections, { id, title }] });
    setNewCollection('');
  }

  function removeCollection(id: string) {
    if (!form) return;
    const collection = form.collections.find((item) => item.id === id);
    if (!collection) return;
    const used = form.resources.filter((item) => item.collection === id).length;
    if (used) {
      notify(`Move or delete the ${used} resource(s) in this folder first.`, 'error');
      return;
    }
    if (!window.confirm(`Delete the empty folder “${collection.title}”?`)) return;
    update({ collections: form.collections.filter((item) => item.id !== id) });
  }

  async function save() {
    if (!form || !dirty) return;
    setSaving(true);
    try {
      const nextSha = await saveArchiveCatalogue(form, sha);
      setSha(nextSha);
      setDirty(false);
      notify('Archive catalogue committed. GitHub Pages will rebuild BnKnArchive.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !form) {
    return <div className="empty-panel"><h2>Loading BnKnArchive…</h2><p>Reading the Archive repository and catalogue.</p></div>;
  }

  if (loadError && !form) {
    return (
      <div className="empty-panel">
        <h2>Archive could not be loaded</h2>
        <p>{loadError}</p>
        <p className="small muted">Create the WenxuanXu-source/BnKnArchive repository and grant this token Contents access, then retry.</p>
        <button className="btn btn-solid" type="button" onClick={() => void load()}>Retry</button>
      </div>
    );
  }

  if (!form) return null;

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>BnKnArchive</h2>
          <p>Publish catalogue metadata to WenxuanXu-source/BnKnArchive. Downloadable files remain on Internet Archive.</p>
        </div>
        <div className="page-actions">
          {dirty && <span className="status draft">Unpublished changes</span>}
          <a className="btn btn-ghost" href={ARCHIVE_SITE.publicUrl} target="_blank" rel="noopener noreferrer">View Archive ↗</a>
          <button className="btn btn-ghost" type="button" onClick={reload} disabled={loading}>Reload</button>
          <button className="btn btn-solid" type="button" onClick={() => void save()} disabled={saving || !dirty || !canPush}>
            {saving ? 'Publishing…' : 'Publish catalogue'}
          </button>
        </div>
      </div>

      {!canPush && (
        <div className="notice-inline">
          <div><strong>Read-only repository access.</strong> Grant the GitHub token Contents: Read and write on BnKnArchive to publish changes.</div>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat"><div className="value">{form.resources.length}</div><div className="label">IA resources</div><div className="note">Metadata in GitHub</div></div>
        <div className="stat"><div className="value">{form.collections.length}</div><div className="label">Folders</div><div className="note">Catalogue sections</div></div>
        <div className="stat"><div className="value">IA</div><div className="label">File hosting</div><div className="note">No documents in Pages</div></div>
        <div className="stat"><div className="value">main</div><div className="label">Publishing branch</div><div className="note">GitHub Actions deployment</div></div>
      </div>

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h3>Internet Archive resources ({form.resources.length})</h3>
              <div className="page-actions">
                <input type="search" placeholder="Search catalogue…" value={query} onChange={(event) => setQuery(event.target.value)} style={{ width: '200px' }} />
                <button className="btn btn-sm btn-solid" type="button" onClick={() => openEditor()}>Add IA item</button>
              </div>
            </div>
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table">
                <thead><tr><th>Title</th><th>Folder</th><th>Format</th><th>Date</th><th /></tr></thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={5}><span className="small muted">No IA resources yet. Add an Internet Archive details or download link to begin.</span></td></tr>
                  )}
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td className="title-cell">{item.title}<small>{item.creator || item.source}</small></td>
                      <td>{form.collections.find((collection) => collection.id === item.collection)?.title || item.collection}</td>
                      <td>{item.format}{item.size ? <small className="muted"> · {item.size}</small> : null}</td>
                      <td>{item.updated || <span className="muted">—</span>}</td>
                      <td>
                        <div className="row-actions">
                          <a className="btn btn-sm btn-ghost" href={item.source} target="_blank" rel="noopener noreferrer">IA ↗</a>
                          <button className="btn btn-sm btn-ghost" type="button" onClick={() => openEditor(item)}>Edit</button>
                          <button className="btn btn-sm btn-danger" type="button" onClick={() => setConfirmDelete(item)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Folders</h3></div>
            <div className="sort-list">
              {form.collections.map((collection) => {
                const count = form.resources.filter((item) => item.collection === collection.id).length;
                return (
                  <div key={collection.id} className="table-toolbar" style={{ border: '1px solid var(--line)', padding: '0.6rem', background: 'var(--bg)' }}>
                    <input
                      type="text"
                      value={collection.title}
                      aria-label="Folder name"
                      onChange={(event) => update({ collections: form.collections.map((item) => (item.id === collection.id ? { ...item, title: event.target.value } : item)) })}
                    />
                    <span className="small muted">{count}</span>
                    <button className="btn btn-sm btn-danger" type="button" onClick={() => removeCollection(collection.id)} aria-label={`Delete ${collection.title}`}>×</button>
                  </div>
                );
              })}
            </div>
            <div className="divider" />
            <div className="field"><label htmlFor="archive-folder">New folder</label><input id="archive-folder" type="text" value={newCollection} onChange={(event) => setNewCollection(event.target.value)} /></div>
            <button className="btn btn-ghost btn-sm" type="button" onClick={addCollection} disabled={!newCollection.trim()}>Add folder</button>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Publishing</h3></div>
            <div className="meta-list">
              <div className="row"><span>Repository</span><span>BnKnArchive</span></div>
              <div className="row"><span>Catalogue</span><span>content/archive.json</span></div>
              <div className="row"><span>Website</span><span>GitHub Pages</span></div>
              <div className="row"><span>Files</span><span>Internet Archive</span></div>
            </div>
            <div className="divider" />
            <p className="small muted" style={{ margin: 0 }}>Apply edits to this page first, then publish the catalogue. Upload or remove the actual documents in Internet Archive separately.</p>
          </div>
        </div>
      </div>

      {editing && (
        <Modal
          title={editing.isNew ? 'Add Internet Archive item' : `Edit ${editing.item.title || 'IA resource'}`}
          wide
          onClose={() => setEditing(null)}
          footer={(
            <>
              <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-solid" type="button" onClick={applyItem}>Apply to catalogue</button>
            </>
          )}
        >
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="ia-source">Internet Archive details or download URL</label>
              <input id="ia-source" type="url" value={editing.item.source} placeholder="https://archive.org/details/…" onChange={(event) => changeEditing({ source: event.target.value })} />
            </div>
            <div className="field span-2">
              <div className="page-actions">
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => void fetchMetadata()} disabled={fetching || !editing.item.source.trim()}>{fetching ? 'Fetching…' : 'Fetch IA metadata'}</button>
                <a className="btn btn-sm btn-ghost" href="https://archive.org" target="_blank" rel="noopener noreferrer">Open Internet Archive ↗</a>
              </div>
              {fetchStatus && <span className="field-hint">{fetchStatus}</span>}
            </div>
            {archiveFiles.length > 0 && (
              <div className="field span-2">
                <label htmlFor="ia-file">File from this IA item</label>
                <select id="ia-file" value={archiveFileName(editing.item.file)} onChange={(event) => selectFile(event.target.value)}>
                  {!archiveFileName(editing.item.file) && <option value="">Select a file…</option>}
                  {archiveFiles.map((file) => <option key={file.name} value={file.name}>{[file.name, file.format, formatArchiveBytes(file.size)].filter(Boolean).join(' · ')}</option>)}
                </select>
              </div>
            )}
            <div className="field span-2"><label htmlFor="ia-title">Title</label><input id="ia-title" type="text" value={editing.item.title} onChange={(event) => changeEditing({ title: event.target.value })} /></div>
            <div className="field"><label htmlFor="ia-creator">Creator</label><input id="ia-creator" type="text" value={editing.item.creator} onChange={(event) => changeEditing({ creator: event.target.value })} /></div>
            <div className="field">
              <label htmlFor="ia-collection">Folder</label>
              <select id="ia-collection" value={editing.item.collection} onChange={(event) => changeEditing({ collection: event.target.value })}>
                {form.collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.title}</option>)}
              </select>
            </div>
            <div className="field span-2"><label htmlFor="ia-description">Description</label><textarea id="ia-description" rows={5} value={editing.item.description} onChange={(event) => changeEditing({ description: event.target.value })} /></div>
            <div className="field"><label htmlFor="ia-format">Format</label><input id="ia-format" type="text" value={editing.item.format} onChange={(event) => changeEditing({ format: event.target.value })} /></div>
            <div className="field"><label htmlFor="ia-size">File size</label><input id="ia-size" type="text" value={editing.item.size} onChange={(event) => changeEditing({ size: event.target.value })} /></div>
            <div className="field span-2"><label htmlFor="ia-updated">Date</label><input id="ia-updated" type="text" value={editing.item.updated} onChange={(event) => changeEditing({ updated: event.target.value })} /></div>
            <div className="field span-2"><label htmlFor="ia-download">IA file download URL</label><input id="ia-download" type="url" value={editing.item.file} placeholder="https://archive.org/download/…" onChange={(event) => changeEditing({ file: event.target.value })} /></div>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <ConfirmModal
          title="Delete IA catalogue entry"
          message={<p>Remove <strong>{confirmDelete.title}</strong> from the catalogue? This does not delete the item or file from Internet Archive.</p>}
          confirmLabel="Delete entry"
          danger
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            update({ resources: form.resources.filter((item) => item.id !== confirmDelete.id) });
            setConfirmDelete(null);
          }}
        />
      )}
    </>
  );
}
