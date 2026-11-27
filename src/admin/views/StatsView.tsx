import { useEffect, useState } from 'react';
import { useAdmin } from '../context';
import { countBackups, listDrafts } from '../db';
import { LANG_LABEL, LANGS } from '../../lib/types';
import { formatDate, formatDateTime } from '../../lib/url';

export default function StatsView() {
  const { data, navigate } = useAdmin();
  const [drafts, setDrafts] = useState(0);
  const [backups, setBackups] = useState(0);

  useEffect(() => {
    listDrafts().then((items) => setDrafts(items.length)).catch(() => setDrafts(0));
    countBackups().then(setBackups).catch(() => setBackups(0));
  }, []);

  const published = data.posts.filter((file) => file.post.status === 'published');
  const unlisted = published.filter((file) => file.post.visibility === 'unlisted');
  const resourceCount = Object.values(data.resources).reduce((sum, version) => sum + version.items.length, 0);
  const latestPublished = [...published].sort((a, b) => Date.parse(b.post.publishedAt) - Date.parse(a.post.publishedAt))[0];
  const latestModified = [...data.posts].filter((file) => file.post.updatedAt).sort((a, b) => b.post.updatedAt.localeCompare(a.post.updatedAt))[0];

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Statistics</h2>
          <p>Figures calculated from repository content and local drafts. No visitor figures are fabricated here.</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat">
          <div className="value">{published.length}</div>
          <div className="label">Published posts</div>
          <div className="note">{unlisted.length} unlisted</div>
        </div>
        <div className="stat">
          <div className="value">{drafts}</div>
          <div className="label">Local drafts</div>
          <div className="note">{backups} backups</div>
        </div>
        <div className="stat">
          <div className="value">{data.collections.length}</div>
          <div className="label">Collections</div>
          <div className="note">{data.tags.length} tags</div>
        </div>
        <div className="stat">
          <div className="value">{resourceCount}</div>
          <div className="label">Resource entries</div>
          <div className="note">Across three language versions</div>
        </div>
      </div>

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>By language</h3></div>
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table">
                <thead>
                  <tr><th>Language</th><th>Posts</th><th>Resources</th><th>CV sections</th></tr>
                </thead>
                <tbody>
                  {LANGS.map((lang) => (
                    <tr key={lang}>
                      <td>{LANG_LABEL[lang]}</td>
                      <td>{published.filter((file) => file.post.language === lang).length}</td>
                      <td>{data.resources[lang].items.length}</td>
                      <td>{data.cv[lang].sections.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Recent activity</h3></div>
            <div className="meta-list">
              <div className="row">
                <span>Latest publication</span>
                <span>
                  {latestPublished
                    ? `${latestPublished.post.title} · ${formatDate(latestPublished.post.publishedAt, 'en')}`
                    : 'None'}
                </span>
              </div>
              <div className="row">
                <span>Latest modification</span>
                <span>{latestModified ? `${latestModified.post.title} · ${formatDateTime(latestModified.post.updatedAt)}` : 'None'}</span>
              </div>
              <div className="row">
                <span>Repository content loaded</span>
                <span>{formatDateTime(data.loadedAt)}</span>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Visitor analytics</h3></div>
            {data.settings.analytics.cloudflareToken ? (
              <>
                <p className="small" style={{ marginTop: 0 }}>
                  Cloudflare Web Analytics is enabled for public pages. Traffic figures remain in Cloudflare;
                  they are not imported into this dashboard because that would require additional API credentials.
                </p>
                <a className="btn btn-ghost btn-sm" href="https://dash.cloudflare.com" target="_blank" rel="noopener noreferrer">
                  Open Cloudflare ↗
                </a>
              </>
            ) : (
              <>
                <p className="small" style={{ marginTop: 0 }}>
                  No analytics token is configured. The website is fully functional without it. Add a
                  Cloudflare Web Analytics token in Settings if you wish to measure visits.
                </p>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => navigate('#/settings')}>Open settings</button>
              </>
            )}
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Environment</h3></div>
            <div className="meta-list">
              <div className="row"><span>Canonical URL</span><span>https://www.wenxuanxu.uk</span></div>
              <div className="row"><span>Repository</span><span>WenxuanXu-source.github.io</span></div>
              <div className="row"><span>Hosting</span><span>GitHub Pages</span></div>
              <div className="row"><span>Builds</span><span>GitHub Actions</span></div>
              <div className="row"><span>Draft storage</span><span>IndexedDB (this browser)</span></div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
