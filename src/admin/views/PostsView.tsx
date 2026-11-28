import { useEffect, useMemo, useState } from 'react';
import { useAdmin } from '../context';
import { ConfirmModal } from '../ui';
import { addBackup, deleteDraft, listDrafts, type DraftRecord } from '../db';
import { deleteFile, errorMessage } from '../github';
import { serializePost, type PostFile } from '../posts';
import { detachPostReferences } from '../data';
import { LANG_LABEL, LANGS, type Lang } from '../../lib/types';
import { formatDate, formatDateTime, postUrl, todayISO } from '../../lib/url';

type Row =
  | { kind: 'committed'; file: PostFile }
  | { kind: 'draft'; draft: DraftRecord };

const PAGE_SIZE = 15;

export default function PostsView() {
  const { data, commitJson, refresh, notify, navigate } = useAdmin();
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState<'all' | Lang>('all');
  const [status, setStatus] = useState('all');
  const [tag, setTag] = useState('all');
  const [collection, setCollection] = useState('all');
  const [page, setPage] = useState(1);
  const [deletingPost, setDeletingPost] = useState<PostFile | null>(null);
  const [deletingDraft, setDeletingDraft] = useState<DraftRecord | null>(null);
  const [busy, setBusy] = useState(false);

  function reloadDrafts() {
    listDrafts().then(setDrafts).catch(() => setDrafts([]));
  }

  useEffect(() => {
    reloadDrafts();
  }, []);

  const rows = useMemo<Row[]>(() => {
    const committed: Row[] = data.posts.map((file) => ({ kind: 'committed', file }));
    const local: Row[] = drafts.map((draft) => ({ kind: 'draft', draft }));
    return [...committed, ...local].sort((a, b) => {
      const dateA = a.kind === 'committed' ? a.file.post.publishedAt : a.draft.meta.publishedAt;
      const dateB = b.kind === 'committed' ? b.file.post.publishedAt : b.draft.meta.publishedAt;
      return (Date.parse(dateB) || 0) - (Date.parse(dateA) || 0);
    });
  }, [data.posts, drafts]);

  const filtered = rows.filter((row) => {
    const meta = row.kind === 'committed' ? row.file.post : row.draft.meta;
    const effectiveStatus = row.kind === 'committed'
      ? (meta.visibility === 'unlisted' ? 'unlisted' : meta.status)
      : (meta.status === 'scheduled' ? 'scheduled' : 'draft');
    if (language !== 'all' && meta.language !== language) return false;
    if (status !== 'all' && effectiveStatus !== status) return false;
    if (tag !== 'all' && !meta.tags.includes(tag)) return false;
    if (collection !== 'all' && !meta.collections.includes(collection)) return false;
    const term = query.trim().toLowerCase();
    if (term && !`${meta.title} ${meta.subtitle} ${meta.excerpt} ${meta.tags.join(' ')} ${meta.slug}`.toLowerCase().includes(term)) return false;
    return true;
  });

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function removePost(file: PostFile) {
    setBusy(true);
    try {
      await addBackup({
        kind: 'post',
        title: file.post.title,
        savedAt: new Date().toISOString(),
        content: serializePost(file.post, file.post.body),
      });
      await deleteFile(file.path, file.sha, `Delete post: ${file.post.title}`);
      try {
        await detachPostReferences(file.post.slug, data, commitJson);
      } catch (cleanupError) {
        notify(
          `The essay was deleted, but a listing still points at it: ${errorMessage(cleanupError)} Open Front Page and Collections to remove it.`,
          'error',
        );
      }
      for (const draft of drafts) {
        if (draft.originalSlug === file.post.slug || draft.meta.slug === file.post.slug) {
          await deleteDraft(draft.id);
        }
      }
      await refresh(true);
      reloadDrafts();
      setDeletingPost(null);
      notify('Post deleted. A copy was saved in local backups.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function discardDraft(draft: DraftRecord) {
    setBusy(true);
    try {
      await deleteDraft(draft.id);
      reloadDrafts();
      setDeletingDraft(null);
      notify('Local draft discarded.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  function resetFilters() {
    setQuery('');
    setLanguage('all');
    setStatus('all');
    setTag('all');
    setCollection('all');
    setPage(1);
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Posts</h2>
          <p>Published essays live in the repository; drafts and scheduled pieces stay in this browser until you publish.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-solid" type="button" onClick={() => navigate('#/posts/new')}>New post</button>
        </div>
      </div>

      <div className="table-toolbar">
        <input
          type="search"
          placeholder="Search titles, tags, slugs…"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(1); }}
        />
        <select value={language} onChange={(event) => { setLanguage(event.target.value as 'all' | Lang); setPage(1); }}>
          <option value="all">All languages</option>
          {LANGS.map((lang) => <option key={lang} value={lang}>{LANG_LABEL[lang]}</option>)}
        </select>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Local drafts</option>
          <option value="scheduled">Scheduled</option>
          <option value="unlisted">Unlisted</option>
        </select>
        <select value={tag} onChange={(event) => { setTag(event.target.value); setPage(1); }}>
          <option value="all">All tags</option>
          {data.tags.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
        <select value={collection} onChange={(event) => { setCollection(event.target.value); setPage(1); }}>
          <option value="all">All collections</option>
          {data.collections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <span className="small muted">{filtered.length} of {rows.length}</span>
        <button className="btn btn-sm btn-ghost" type="button" onClick={resetFilters}>Clear</button>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Title</th><th>Language</th><th>Status</th><th>Published</th><th>Updated</th><th />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr><td colSpan={6}><span className="small muted">No posts match this filter.</span></td></tr>
            )}
            {visible.map((row) => {
              if (row.kind === 'committed') {
                const post = row.file.post;
                const isDraft = drafts.some((draft) => draft.originalSlug === post.slug);
                return (
                  <tr key={`post-${row.file.path}`}>
                    <td className="title-cell">
                      {post.title}
                      <small>{post.slug} · {post.collections.join(', ') || 'no collection'}</small>
                    </td>
                    <td><span className="status">{LANG_LABEL[post.language]}</span></td>
                    <td>
                      <span className={`status ${post.visibility === 'unlisted' ? 'unlisted' : post.status}`}>
                        {post.visibility === 'unlisted' ? 'unlisted' : post.status}
                      </span>
                      {isDraft && <span className="status draft local" style={{ marginLeft: '0.25rem' }}>local edits</span>}
                    </td>
                    <td>{post.publishedAt ? formatDate(post.publishedAt, 'en', { month: 'short' }) : '—'}</td>
                    <td>{post.updatedAt ? formatDate(post.updatedAt, 'en', { month: 'short' }) : '—'}</td>
                    <td>
                      <div className="row-actions">
                        <a className="btn btn-sm btn-ghost" href={postUrl(post)} target="_blank" rel="noopener noreferrer">View</a>
                        <button className="btn btn-sm btn-ghost" type="button" onClick={() => navigate(`#/posts/edit/${encodeURIComponent(post.slug)}`)}>Edit</button>
                        <button className="btn btn-sm btn-danger" type="button" onClick={() => setDeletingPost(row.file)} disabled={busy}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              }
              const meta = row.draft.meta;
              const due = meta.status === 'scheduled' && meta.publishedAt && meta.publishedAt <= todayISO();
              return (
                <tr key={`draft-${row.draft.id}`}>
                  <td className="title-cell">
                    {meta.title || 'Untitled draft'}
                    <small>{meta.slug || 'no slug'} · saved locally {formatDateTime(row.draft.savedAt)}</small>
                  </td>
                  <td><span className="status">{LANG_LABEL[meta.language]}</span></td>
                  <td>
                    <span className={`status ${due ? 'scheduled' : 'draft'} local`}>
                      {due ? 'scheduled · due' : meta.status === 'scheduled' ? 'scheduled' : 'local draft'}
                    </span>
                  </td>
                  <td>{meta.publishedAt ? formatDate(meta.publishedAt, 'en', { month: 'short' }) : '—'}</td>
                  <td>—</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn btn-sm btn-solid" type="button" onClick={() => navigate(`#/posts/draft/${encodeURIComponent(row.draft.id)}`)}>Open</button>
                      <button className="btn btn-sm btn-danger" type="button" onClick={() => setDeletingDraft(row.draft)} disabled={busy}>Discard</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="pagination">
          <button className="btn btn-sm btn-ghost" type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage} of {pageCount}</span>
          <button className="btn btn-sm btn-ghost" type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
        </div>
      )}

      {deletingPost && (
        <ConfirmModal
          title="Delete post"
          danger
          busy={busy}
          confirmLabel="Delete post"
          message={(
            <>
              <p>Delete <strong>“{deletingPost.post.title}”</strong> from the repository?</p>
              <p className="small muted">
                The file is removed from the public site. A copy is stored in this browser’s local backups;
                Git history also retains the removed file.
              </p>
            </>
          )}
          onConfirm={() => void removePost(deletingPost)}
          onClose={() => setDeletingPost(null)}
        />
      )}

      {deletingDraft && (
        <ConfirmModal
          title="Discard local draft"
          danger
          busy={busy}
          confirmLabel="Discard draft"
          message={(
            <>
              <p>Discard the local draft <strong>“{deletingDraft.meta.title || 'Untitled'}”</strong>?</p>
              <p className="small muted">This only affects this browser. Published content is unchanged.</p>
            </>
          )}
          onConfirm={() => void discardDraft(deletingDraft)}
          onClose={() => setDeletingDraft(null)}
        />
      )}
    </>
  );
}
