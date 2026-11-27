import { useMemo, useState } from 'react';
import { useAdmin } from '../context';
import { ConfirmModal } from '../ui';
import { errorMessage } from '../github';
import { serializePost } from '../posts';
import type { TagRecord } from '../../lib/types';
import { todayISO } from '../../lib/url';

export default function TagsView() {
  const { data, commitJson, commitText, refresh, notify } = useAdmin();
  const [newTag, setNewTag] = useState('');
  const [renaming, setRenaming] = useState<{ old: string; value: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const file of data.posts) {
      for (const tag of file.post.tags) map.set(tag, (map.get(tag) ?? 0) + 1);
    }
    return map;
  }, [data.posts]);

  async function create() {
    const name = newTag.trim();
    if (!name) return;
    if (data.tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) {
      notify('That tag already exists.', 'error');
      return;
    }
    setBusy(true);
    try {
      const tags: TagRecord[] = [...data.tags, { name }];
      await commitJson('content/tags.json', tags, `Create tag: ${name}`);
      await refresh(true);
      setNewTag('');
      notify(`Tag “${name}” created.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function rename(oldName: string, value: string) {
    const name = value.trim();
    if (!name || name === oldName) { setRenaming(null); return; }
    if (data.tags.some((tag) => tag.name === name)) {
      notify('A tag with that name already exists.', 'error');
      return;
    }
    if (!window.confirm(`Rename “${oldName}” to “${name}”?\n\nTag pages are addressed by slug, so the public URL of this tag will also change.`)) return;
    setBusy(true);
    try {
      const affected = data.posts.filter((file) => file.post.tags.includes(oldName));
      let index = 0;
      for (const file of affected) {
        index += 1;
        setProgress(`Updating post ${index} of ${affected.length}…`);
        const tags = file.post.tags.map((tag) => (tag === oldName ? name : tag));
        const meta = { ...file.post, tags, updatedAt: todayISO() };
        await commitText(file.path, serializePost(meta, file.post.body), `Rename tag “${oldName}” → “${name}” in “${file.post.title}”`, file.sha);
      }
      const tags = data.tags.map((tag) => (tag.name === oldName ? { name } : tag));
      setProgress('Updating tag registry…');
      await commitJson('content/tags.json', tags, `Rename tag: ${oldName} → ${name}`);
      await refresh(true);
      setRenaming(null);
      notify('Tag renamed.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
      await refresh(true);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  async function remove(name: string) {
    setBusy(true);
    try {
      const affected = data.posts.filter((file) => file.post.tags.includes(name));
      let index = 0;
      for (const file of affected) {
        index += 1;
        setProgress(`Updating post ${index} of ${affected.length}…`);
        const tags = file.post.tags.filter((tag) => tag !== name);
        const meta = { ...file.post, tags, updatedAt: todayISO() };
        await commitText(file.path, serializePost(meta, file.post.body), `Remove tag “${name}” from “${file.post.title}”`, file.sha);
      }
      setProgress('Updating tag registry…');
      const tags = data.tags.filter((tag) => tag.name !== name);
      await commitJson('content/tags.json', tags, `Delete tag: ${name}`);
      await refresh(true);
      setDeleting(null);
      notify('Tag deleted.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
      await refresh(true);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Tags</h2>
          <p>Tags are created by you; no predefined categories are imposed. Renaming updates every essay and changes the tag URL.</p>
        </div>
        <div className="page-actions">
          <input
            type="text"
            placeholder="New tag name"
            value={newTag}
            onChange={(event) => setNewTag(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') void create(); }}
            style={{ width: '200px' }}
          />
          <button className="btn btn-solid" type="button" onClick={() => void create()} disabled={busy || !newTag.trim()}>
            Create tag
          </button>
        </div>
      </div>

      {progress && <div className="notice-inline"><span>{progress}</span></div>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Tag</th><th>Essays</th><th>Used in</th><th /></tr>
          </thead>
          <tbody>
            {data.tags.length === 0 && (
              <tr><td colSpan={4}><span className="muted small">No tags yet.</span></td></tr>
            )}
            {data.tags.map((tag) => {
              const posts = data.posts.filter((file) => file.post.tags.includes(tag.name));
              return (
                <tr key={tag.name}>
                  <td className="title-cell">
                    {renaming?.old === tag.name ? (
                      <input
                        type="text"
                        value={renaming.value}
                        autoFocus
                        onChange={(event) => setRenaming({ old: tag.name, value: event.target.value })}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') void rename(tag.name, renaming.value);
                          if (event.key === 'Escape') setRenaming(null);
                        }}
                      />
                    ) : tag.name}
                  </td>
                  <td>{posts.length}</td>
                  <td>
                    <span className="small muted">
                      {posts.length ? posts.map((file) => file.post.title).join(' · ') : 'Unused'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      {renaming?.old === tag.name ? (
                        <>
                          <button className="btn btn-sm btn-solid" type="button" onClick={() => void rename(tag.name, renaming.value)} disabled={busy}>Save</button>
                          <button className="btn btn-sm btn-ghost" type="button" onClick={() => setRenaming(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button className="btn btn-sm btn-ghost" type="button" onClick={() => setRenaming({ old: tag.name, value: tag.name })} disabled={busy}>Rename</button>
                          <button className="btn btn-sm btn-danger" type="button" onClick={() => setDeleting(tag.name)} disabled={busy}>Delete</button>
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

      {deleting && (
        <ConfirmModal
          title="Delete tag"
          danger
          busy={busy}
          confirmLabel="Delete tag"
          message={(
            <>
              <p>
                Delete <strong>“{deleting}”</strong> from the registry and remove it from{' '}
                {counts.get(deleting) ?? 0} essay(s)?
              </p>
              <p className="small muted">Each affected essay will be committed separately. Git history preserves the change.</p>
            </>
          )}
          onConfirm={() => void remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
