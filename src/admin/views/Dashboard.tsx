import { useEffect, useState } from 'react';
import { useAdmin } from '../context';
import { countBackups, listDrafts, type DraftRecord } from '../db';
import { LANG_SHORT } from '../../lib/types';
import { formatDate, formatDateTime, postUrl, todayISO } from '../../lib/url';

export default function Dashboard() {
  const { data, navigate } = useAdmin();
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [backups, setBackups] = useState(0);
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    listDrafts().then(setDrafts).catch((error: Error) => setDraftError(error.message));
    countBackups().then(setBackups).catch(() => setBackups(0));
  }, []);

  const published = data.posts.filter((file) => file.post.status === 'published');
  const latestPublished = [...published].sort((a, b) => Date.parse(b.post.publishedAt) - Date.parse(a.post.publishedAt))[0];
  const latestModified = [...data.posts].sort((a, b) => (b.post.updatedAt || b.post.publishedAt).localeCompare(a.post.updatedAt || a.post.publishedAt))[0];
  const recentPublished = [...published]
    .sort((a, b) => Date.parse(b.post.publishedAt) - Date.parse(a.post.publishedAt))
    .slice(0, 6);
  const recentModified = [...data.posts]
    .filter((file) => file.post.updatedAt)
    .sort((a, b) => b.post.updatedAt.localeCompare(a.post.updatedAt))
    .slice(0, 6);

  const resourceCount = Object.values(data.resources).reduce((sum, version) => sum + version.items.length, 0);
  const due = drafts.filter((draft) => draft.meta.status === 'scheduled' && draft.meta.publishedAt && draft.meta.publishedAt <= todayISO());

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Overview</h2>
          <p>Content stored in the repository, drafts kept in this browser. Saving to GitHub triggers a new deployment.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-solid" type="button" onClick={() => navigate('#/posts/new')}>New essay</button>
          <button className="btn btn-ghost" type="button" onClick={() => navigate('#/media')}>Upload media</button>
        </div>
      </div>

      {draftError && <p className="field-hint" style={{ color: '#e07a6b' }}>Local drafts unavailable: {draftError}</p>}
      {due.length > 0 && (
        <div className="notice-inline">
          <div>
            <strong style={{ color: 'var(--emphasis)' }}>{due.length} scheduled draft{due.length > 1 ? 's are' : ' is'} due.</strong>{' '}
            Scheduled pieces stay in this browser only. Open and publish {due.length > 1 ? 'them' : 'it'} to make the content public.
          </div>
          <div className="actions">
            <button className="btn btn-sm btn-solid" type="button" onClick={() => navigate('#/posts')}>Review scheduled</button>
          </div>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat">
          <div className="value">{published.length}</div>
          <div className="label">Published posts</div>
          <div className="note">{latestPublished ? `Latest ${formatDate(latestPublished.post.publishedAt, 'en', { month: 'short' })}` : 'None yet'}</div>
        </div>
        <div className="stat">
          <div className="value">{drafts.length}</div>
          <div className="label">Local drafts</div>
          <div className="note">Stored in IndexedDB</div>
        </div>
        <div className="stat">
          <div className="value">{data.collections.length}</div>
          <div className="label">Collections</div>
          <div className="note">{data.tags.length} tags · {resourceCount} resource entries</div>
        </div>
        <div className="stat">
          <div className="value">{data.media.length}</div>
          <div className="label">Media files</div>
          <div className="note">{backups} local backup{backups === 1 ? '' : 's'}</div>
        </div>
      </div>

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h3>Recently published</h3>
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => navigate('#/posts')}>All posts</button>
            </div>
            {recentPublished.length === 0 ? (
              <p className="empty-panel">No published posts yet.</p>
            ) : (
              <div className="table-wrap" style={{ border: 0 }}>
                <table className="data-table">
                  <thead>
                    <tr><th>Title</th><th>Language</th><th>Published</th><th /></tr>
                  </thead>
                  <tbody>
                    {recentPublished.map((file) => (
                      <tr key={file.path}>
                        <td className="title-cell">
                          {file.post.title}
                          <small>{file.post.tags.join(' · ')}</small>
                        </td>
                        <td><span className="status">{LANG_SHORT[file.post.language]}</span></td>
                        <td>{formatDate(file.post.publishedAt, 'en', { month: 'short' })}</td>
                        <td>
                          <div className="row-actions">
                            <a className="btn btn-sm btn-ghost" href={postUrl(file.post)} target="_blank" rel="noopener noreferrer">View</a>
                            <button className="btn btn-sm btn-ghost" type="button" onClick={() => navigate(`#/posts/edit/${encodeURIComponent(file.post.slug)}`)}>Edit</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <h3>Recently modified content</h3>
              <span className="small muted">{latestModified ? `Last: ${formatDateTime(latestModified.post.updatedAt || latestModified.post.publishedAt)}` : ''}</span>
            </div>
            {recentModified.length === 0 ? (
              <p className="empty-panel">No modification records yet.</p>
            ) : (
              <div className="meta-list">
                {recentModified.map((file) => (
                  <div className="row" key={file.path}>
                    <span>{formatDateTime(file.post.updatedAt)}</span>
                    <span>{file.post.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Quick actions</h3></div>
            <div className="quick-grid">
              <a className="quick" href="#/posts/new" onClick={(event) => { event.preventDefault(); navigate('#/posts/new'); }}>
                New essay <span>Markdown or visual</span>
              </a>
              <a className="quick" href="#/home" onClick={(event) => { event.preventDefault(); navigate('#/home'); }}>
                Front page <span>Three languages</span>
              </a>
              <a className="quick" href="#/cv" onClick={(event) => { event.preventDefault(); navigate('#/cv'); }}>
                Curriculum vitae <span>Sections & PDF</span>
              </a>
              <a className="quick" href="#/resources" onClick={(event) => { event.preventDefault(); navigate('#/resources'); }}>
                Online resources <span>Directory</span>
              </a>
              <a className="quick" href="#/collections" onClick={(event) => { event.preventDefault(); navigate('#/collections'); }}>
                Collections <span>Group essays</span>
              </a>
              <a className="quick" href="#/media" onClick={(event) => { event.preventDefault(); navigate('#/media'); }}>
                Media library <span>Images & PDFs</span>
              </a>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Connection</h3></div>
            <div className="meta-list">
              <div className="row"><span>Repository</span><span>WenxuanXu-source.github.io</span></div>
              <div className="row"><span>Branch</span><span>main</span></div>
              <div className="row"><span>Authentication</span><span>Fine-grained token · session</span></div>
              <div className="row"><span>Deployment</span><span>GitHub Actions on push</span></div>
            </div>
            <div className="divider" />
            <p className="small muted" style={{ margin: 0 }}>
              Commits to <span className="mono">main</span> trigger the Pages workflow. A publish usually goes
              live within a minute or two; drafts and scheduled pieces never leave this browser until you publish.
            </p>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Local drafts</h3></div>
            {drafts.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No local drafts. Anything you save as a draft appears here.</p>
            ) : (
              <div className="meta-list">
                {drafts.slice(0, 5).map((draft) => (
                  <div className="row" key={draft.id}>
                    <span>{draft.meta.title || 'Untitled'}</span>
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => navigate(`#/posts/draft/${encodeURIComponent(draft.id)}`)}>Open</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
