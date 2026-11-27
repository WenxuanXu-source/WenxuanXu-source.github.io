import { useMemo, useState } from 'react';
import { useAdmin } from '../context';
import { ConfirmModal } from '../ui';
import { errorMessage } from '../github';
import { serializePost } from '../posts';
import { slugify, todayISO } from '../../lib/url';
import type { CollectionRecord } from '../../lib/types';

export default function CollectionsView() {
  const { data, commitJson, commitText, refresh, notify } = useAdmin();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<{ id: string; title: string; description: string } | null>(null);
  const [deleting, setDeleting] = useState<CollectionRecord | null>(null);
  const [selected, setSelected] = useState<string>(data.collections[0]?.id || '');
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const members = useMemo(() => {
    const collection = data.collections.find((item) => item.id === selected);
    if (!collection) return [];
    return data.posts
      .filter((file) => file.post.collections.includes(collection.id))
      .sort((a, b) => {
        const ai = collection.order?.indexOf(a.post.slug) ?? -1;
        const bi = collection.order?.indexOf(b.post.slug) ?? -1;
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return Date.parse(b.post.publishedAt) - Date.parse(a.post.publishedAt);
      });
  }, [data.collections, data.posts, selected]);

  const collection = data.collections.find((item) => item.id === selected);

  async function create() {
    const trimmed = title.trim();
    if (!trimmed) return;
    const id = slugify(trimmed);
    if (!id) { notify('The title does not produce a usable identifier.', 'error'); return; }
    if (data.collections.some((item) => item.id === id)) { notify('A collection with this identifier already exists.', 'error'); return; }
    setBusy(true);
    try {
      const next: CollectionRecord[] = [...data.collections, { id, title: trimmed, description: description.trim(), order: [] }];
      await commitJson('content/collections.json', next, `Create collection: ${trimmed}`);
      await refresh(true);
      setTitle('');
      setDescription('');
      setSelected(id);
      notify('Collection created.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const trimmed = editing.title.trim();
    if (!trimmed) { notify('A collection title is required.', 'error'); return; }
    setBusy(true);
    try {
      const next = data.collections.map((item) => item.id === editing.id
        ? { ...item, title: trimmed, description: editing.description.trim() }
        : item);
      await commitJson('content/collections.json', next, `Update collection: ${trimmed}`);
      await refresh(true);
      setEditing(null);
      notify('Collection updated.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeCollection(target: CollectionRecord) {
    setBusy(true);
    try {
      const affected = data.posts.filter((file) => file.post.collections.includes(target.id));
      let index = 0;
      for (const file of affected) {
        index += 1;
        setProgress(`Removing from essay ${index} of ${affected.length}…`);
        const meta = {
          ...file.post,
          collections: file.post.collections.filter((id) => id !== target.id),
          updatedAt: todayISO(),
        };
        await commitText(file.path, serializePost(meta, file.post.body), `Remove “${file.post.title}” from collection “${target.title}”`, file.sha);
      }
      for (const lang of ['en', 'zh', 'ja'] as const) {
        const home = data.home[lang];
        if (home.featuredCollections.includes(target.id)) {
          setProgress(`Updating ${lang} front page…`);
          await commitJson(
            `content/home/${lang}.json`,
            { ...home, featuredCollections: home.featuredCollections.filter((id) => id !== target.id) },
            `Remove collection “${target.title}” from ${lang} front page`,
          );
        }
      }
      setProgress('Updating collection registry…');
      await commitJson(
        'content/collections.json',
        data.collections.filter((item) => item.id !== target.id),
        `Delete collection: ${target.title}`,
      );
      await refresh(true);
      setDeleting(null);
      setSelected(data.collections.find((item) => item.id !== target.id)?.id || '');
      notify('Collection deleted.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
      await refresh(true);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  async function saveOrder(nextMembers: typeof members) {
    if (!collection) return;
    setBusy(true);
    try {
      const next = data.collections.map((item) => item.id === collection.id
        ? { ...item, order: nextMembers.map((file) => file.post.slug) }
        : item);
      await commitJson('content/collections.json', next, `Reorder collection: ${collection.title}`);
      await refresh(true);
      notify('Collection order saved.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...members];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    void saveOrder(next);
  }

  async function addMember(slug: string) {
    if (!collection || !slug) return;
    const file = data.posts.find((item) => item.post.slug === slug);
    if (!file) return;
    setBusy(true);
    try {
      const meta = {
        ...file.post,
        collections: [...new Set([...file.post.collections, collection.id])],
        updatedAt: todayISO(),
      };
      await commitText(file.path, serializePost(meta, file.post.body), `Add “${file.post.title}” to collection “${collection.title}”`, file.sha);
      const next = data.collections.map((item) => item.id === collection.id
        ? { ...item, order: [...(item.order || []), file.post.slug] }
        : item);
      await commitJson('content/collections.json', next, `Update collection order: ${collection.title}`);
      await refresh(true);
      setAdding('');
      notify('Essay added to collection.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(slug: string) {
    if (!collection) return;
    const file = data.posts.find((item) => item.post.slug === slug);
    if (!file) return;
    setBusy(true);
    try {
      const meta = {
        ...file.post,
        collections: file.post.collections.filter((id) => id !== collection.id),
        updatedAt: todayISO(),
      };
      await commitText(file.path, serializePost(meta, file.post.body), `Remove “${file.post.title}” from collection “${collection.title}”`, file.sha);
      const next = data.collections.map((item) => item.id === collection.id
        ? { ...item, order: (item.order || []).filter((itemSlug) => itemSlug !== slug) }
        : item);
      await commitJson('content/collections.json', next, `Update collection order: ${collection.title}`);
      await refresh(true);
      notify('Essay removed from collection.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  const available = data.posts.filter((file) => !file.post.collections.includes(selected));

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Collections</h2>
          <p>Collections group essays into reading sequences. Titles and descriptions are shared across interface languages.</p>
        </div>
      </div>

      {progress && <div className="notice-inline"><span>{progress}</span></div>}

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>All collections</h3></div>
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table">
                <thead>
                  <tr><th>Title</th><th>Essays</th><th /></tr>
                </thead>
                <tbody>
                  {data.collections.length === 0 && (
                    <tr><td colSpan={3}><span className="small muted">No collections yet.</span></td></tr>
                  )}
                  {data.collections.map((item) => {
                    const count = data.posts.filter((file) => file.post.collections.includes(item.id)).length;
                    return (
                      <tr key={item.id}>
                        <td className="title-cell">
                          {editing?.id === item.id ? (
                            <>
                              <input
                                type="text"
                                value={editing.title}
                                onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                              />
                              <textarea
                                rows={2}
                                value={editing.description}
                                onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                                style={{ marginTop: '0.4rem' }}
                              />
                            </>
                          ) : (
                            <>
                              {item.title}
                              <small>{item.id}</small>
                            </>
                          )}
                        </td>
                        <td>{count}</td>
                        <td>
                          <div className="row-actions">
                            {editing?.id === item.id ? (
                              <>
                                <button className="btn btn-sm btn-solid" type="button" onClick={() => void saveEdit()} disabled={busy}>Save</button>
                                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
                              </>
                            ) : (
                              <>
                                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setEditing({ id: item.id, title: item.title, description: item.description })} disabled={busy}>Edit</button>
                                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setSelected(item.id)}>Manage</button>
                                <button className="btn btn-sm btn-danger" type="button" onClick={() => setDeleting(item)} disabled={busy}>Delete</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Create a collection</h3></div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="c-title">Title</label>
                <input id="c-title" type="text" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Reading Notes" />
              </div>
              <div className="field">
                <label htmlFor="c-desc">Description</label>
                <input id="c-desc" type="text" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A short description" />
              </div>
            </div>
            <button className="btn btn-solid" type="button" onClick={() => void create()} disabled={busy || !title.trim()}>Create</button>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Reading order</h3></div>
            {!collection ? (
              <p className="small muted">Select a collection to manage its order.</p>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="c-select">Collection</label>
                  <select id="c-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
                    {data.collections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </div>
                <div className="sort-list">
                  {members.length === 0 && <p className="small muted">No essays in this collection yet.</p>}
                  {members.map((file, index) => (
                    <div className="sort-item" key={file.post.slug}>
                      <span className="num">{String(index + 1).padStart(2, '0')}</span>
                      <span className="small">{file.post.title}</span>
                      <span className="actions">
                        <button className="btn btn-sm btn-ghost" type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label="Move up">↑</button>
                        <button className="btn btn-sm btn-ghost" type="button" onClick={() => move(index, 1)} disabled={busy || index === members.length - 1} aria-label="Move down">↓</button>
                        <button className="btn btn-sm btn-danger" type="button" onClick={() => void removeMember(file.post.slug)} disabled={busy} aria-label="Remove from collection">×</button>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="divider" />
                <div className="field">
                  <label htmlFor="c-add">Add an essay</label>
                  <select id="c-add" value={adding} onChange={(event) => setAdding(event.target.value)}>
                    <option value="">Choose an essay…</option>
                    {available.map((file) => (
                      <option key={file.post.slug} value={file.post.slug}>{file.post.title}</option>
                    ))}
                  </select>
                </div>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => void addMember(adding)} disabled={busy || !adding}>Add to collection</button>
              </>
            )}
          </div>
        </div>
      </div>

      {deleting && (
        <ConfirmModal
          title="Delete collection"
          danger
          busy={busy}
          confirmLabel="Delete collection"
          message={(
            <>
              <p>Delete <strong>“{deleting.title}”</strong>?</p>
              <p className="small muted">
                Its identifier will be removed from every essay and from every front page. The essays themselves are kept.
              </p>
            </>
          )}
          onConfirm={() => void removeCollection(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
