import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminContext, type AdminApi } from './context';
import {
  GitHubError, errorMessage, putFile, setToken, verifyConnection,
  type Connection,
} from './github';
import { loadAdminData, type AdminData } from './data';
import { listDrafts } from './db';
import { Spinner, ToastStack, type ToastItem } from './ui';
import Dashboard from './views/Dashboard';
import PostsView from './views/PostsView';
import PostEditor from './views/PostEditor';
import CollectionsView from './views/CollectionsView';
import TagsView from './views/TagsView';
import MediaView from './views/MediaView';
import HomeView from './views/HomeView';
import CVView from './views/CVView';
import ResourcesView from './views/ResourcesView';
import ArchiveView from './views/ArchiveView';
import StatsView from './views/StatsView';
import SettingsView from './views/SettingsView';
import { ARCHIVE_SITE, MAIN_SITE, SITES } from './sites';

const TOKEN_KEY = 'wxb-gh-token';
const REMEMBERED_TOKEN_KEY = 'wxb-gh-token-remembered';
const REMEMBER_DURATION = 7 * 24 * 60 * 60 * 1000;

interface RememberedToken {
  token: string;
  expiresAt: number;
}

function removeRememberedToken() {
  try {
    localStorage.removeItem(REMEMBERED_TOKEN_KEY);
  } catch {
    /* Storage may be unavailable. */
  }
}

function readRememberedToken(): RememberedToken | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_TOKEN_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<RememberedToken>;
    if (typeof saved.token !== 'string' || !saved.token || typeof saved.expiresAt !== 'number' || saved.expiresAt <= Date.now()) {
      localStorage.removeItem(REMEMBERED_TOKEN_KEY);
      return null;
    }
    return { token: saved.token, expiresAt: saved.expiresAt };
  } catch {
    removeRememberedToken();
    return null;
  }
}

function clearTokens() {
  sessionStorage.removeItem(TOKEN_KEY);
  removeRememberedToken();
}

type Route =
  | { name: 'dashboard' | 'archive' | 'posts' | 'collections' | 'tags' | 'media' | 'home' | 'cv' | 'resources' | 'settings' | 'stats' }
  | { name: 'editor'; kind: 'new' | 'edit' | 'draft'; param?: string };

const TITLES: Record<Exclude<Route['name'], 'editor'>, string> = {
  dashboard: 'Main Website',
  archive: 'BnKnArchive',
  posts: 'Posts',
  collections: 'Collections',
  tags: 'Tags',
  media: 'Media Library',
  home: 'Front Page',
  cv: 'Curriculum Vitae',
  resources: 'Online Resources',
  settings: 'Settings',
  stats: 'Statistics',
};

function parseRoute(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { name: 'dashboard' };
  const parts = raw.split('/').filter(Boolean);
  const [view, second, third] = parts;
  switch (view) {
    case 'archive':
      return { name: 'archive' };
    case 'posts':
      if (second === 'new') return { name: 'editor', kind: 'new' };
      if (second === 'edit' && third) return { name: 'editor', kind: 'edit', param: decodeURIComponent(third) };
      if (second === 'draft' && third) return { name: 'editor', kind: 'draft', param: decodeURIComponent(third) };
      return { name: 'posts' };
    case 'collections':
      return { name: 'collections' };
    case 'tags':
      return { name: 'tags' };
    case 'media':
      return { name: 'media' };
    case 'home':
      return { name: 'home' };
    case 'cv':
      return { name: 'cv' };
    case 'resources':
      return { name: 'resources' };
    case 'settings':
      return { name: 'settings' };
    case 'stats':
      return { name: 'stats' };
    default:
      return { name: 'dashboard' };
  }
}

interface LoginScreenProps {
  busy: boolean;
  error: string;
  onConnect: (token: string, remember: boolean) => void;
}

function LoginScreen({ busy, error, onConnect }: LoginScreenProps) {
  const [token, setTokenValue] = useState('');
  const [reveal, setReveal] = useState(false);
  const [remember, setRemember] = useState(false);

  return (
    <div className="login-screen">
      <section className="login-intro">
        <span className="kicker">Wenxuan Xu · Administration</span>
        <h1>A quiet control room<br />for every public site.</h1>
        <div className="rule" />
        <p>
          The administration interface is a lightweight multi-site CMS. It reads and writes content
          directly through the GitHub API; there is no separate database and no server to maintain.
        </p>
        <p className="small">
          The main website and BnKnArchive share this login while publishing to their own repositories.
          GitHub Actions rebuilds the corresponding site after each commit.
        </p>
      </section>

      <section className="login-form-wrap">
        <form
          className="login-form"
          onSubmit={(event) => {
            event.preventDefault();
            onConnect(token.trim(), remember);
          }}
        >
          <h2>Connect to GitHub</h2>
          <p className="muted">
            Enter a fine-grained personal access token for the registered site repositories.
          </p>

          <div className="notice">
            <strong style={{ color: 'var(--emphasis)' }}>Client-side access.</strong>{' '}
            GitHub Pages has no server-side authentication. By default, the token is held in this tab’s
            sessionStorage only and cleared on logout or when the tab closes. The optional seven-day
            remember feature stores the token in this browser’s localStorage; use it only on a trusted
            personal device.
          </div>

          {error && <div className="notice error">{error}</div>}

          <div className="field">
            <label htmlFor="gh-token">Personal access token</label>
            <input
              id="gh-token"
              type={reveal ? 'text' : 'password'}
              value={token}
              autoComplete="off"
              spellCheck={false}
              placeholder="github_pat_…"
              onChange={(event) => setTokenValue(event.target.value)}
              required
            />
          </div>

          <label className="check">
            <input type="checkbox" checked={reveal} onChange={(event) => setReveal(event.target.checked)} />
            Show token while typing
          </label>

          <label className="check">
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            Remember this GitHub token for 7 days on this device
          </label>

          <button className="btn btn-solid" type="submit" disabled={busy || token.trim().length < 10}>
            {busy ? 'Verifying…' : 'Connect'}
          </button>

          <div className="login-help">
            <strong style={{ color: 'var(--text)' }}>Create the token</strong>
            <ol>
              <li>Open GitHub → Settings → Developer settings → Fine-grained tokens.</li>
              <li>Repository access: <em>Only select repositories</em> → <span className="mono">WenxuanXu-source.github.io</span> and <span className="mono">BnKnArchive</span>.</li>
              <li>Repository permissions: <em>Contents</em> → Read and write. Nothing else is required.</li>
            </ol>
            <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">
              github.com/settings/personal-access-tokens/new ↗
            </a>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function AdminApp() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [draftCount, setDraftCount] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const shasRef = useRef<Record<string, string>>({});

  const notify = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, kind, message }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 6500);
  }, []);

  const dismissToast = (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id));

  const bumpDrafts = useCallback(() => {
    void listDrafts().then((drafts) => setDraftCount(drafts.length)).catch(() => setDraftCount(0));
  }, []);

  const load = useCallback(async () => {
    setLoadingData(true);
    setLoadError('');
    try {
      const next = await loadAdminData();
      shasRef.current = { ...next.shas };
      setData(next);
      bumpDrafts();
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoadingData(false);
    }
  }, [bumpDrafts]);

  const connect = useCallback(async (candidate: string, remember = false, remembered = false) => {
    setAuthBusy(true);
    setAuthError('');
    setToken(candidate);
    try {
      const nextConnection = await verifyConnection();
      sessionStorage.setItem(TOKEN_KEY, candidate);
      if (remember) {
        try {
          const saved: RememberedToken = { token: candidate, expiresAt: Date.now() + REMEMBER_DURATION };
          localStorage.setItem(REMEMBERED_TOKEN_KEY, JSON.stringify(saved));
        } catch {
          notify('Connected for this tab, but the browser could not remember the token for seven days.', 'error');
        }
      } else if (!remembered) {
        removeRememberedToken();
      }
      setConnection(nextConnection);
      if (!nextConnection.push) {
        notify('Connected, but the token does not report write permission. Saving will fail unless it has Contents: Read and write.', 'error');
      }
      await load();
    } catch (error) {
      setToken('');
      setConnection(null);
      setData(null);
      if (!(error instanceof GitHubError) || error.kind === 'auth') clearTokens();
      setAuthError(errorMessage(error));
    } finally {
      setAuthBusy(false);
    }
  }, [load, notify]);

  useEffect(() => {
    const stored = sessionStorage.getItem(TOKEN_KEY);
    const remembered = readRememberedToken();
    if (stored) void connect(stored, false, Boolean(remembered));
    else if (remembered) void connect(remembered.token, false, true);
    // Only attempt the stored token once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previousHash = useRef(window.location.hash);

  useEffect(() => {
    const sync = () => {
      const dirty = Boolean((window as unknown as { __wxbDirty?: boolean }).__wxbDirty);
      const allowed = Boolean((window as unknown as { __wxbAllowNav?: boolean }).__wxbAllowNav);
      if (dirty && !allowed) {
        if (!window.confirm('You have unsaved changes on this page. Leave anyway?')) {
          window.history.replaceState(null, '', previousHash.current || '#/dashboard');
          return;
        }
      }
      (window as unknown as { __wxbAllowNav?: boolean }).__wxbAllowNav = false;
      previousHash.current = window.location.hash;
      setRoute(parseRoute());
      setNavOpen(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', sync);
    if (!window.location.hash) window.history.replaceState(null, '', '#/dashboard');
    previousHash.current = window.location.hash;
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const navigate = useCallback((hash: string) => {
    const dirty = Boolean((window as unknown as { __wxbDirty?: boolean }).__wxbDirty);
    if (dirty && !window.confirm('You have unsaved changes on this page. Leave anyway?')) return;
    (window as unknown as { __wxbAllowNav?: boolean }).__wxbAllowNav = true;
    window.location.hash = hash;
  }, []);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const next = await loadAdminData();
      shasRef.current = { ...next.shas };
      setData(next);
      bumpDrafts();
      if (!silent) notify('Repository content reloaded.', 'success');
      return true;
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'auth') {
        clearTokens();
        setConnection(null);
        setData(null);
        setAuthError('Your session token is no longer valid. Please reconnect.');
      } else {
        notify(errorMessage(error), 'error');
      }
      return false;
    } finally {
      setRefreshing(false);
    }
  }, [bumpDrafts, notify]);

  const commitJson = useCallback(async (path: string, value: unknown, message: string) => {
    const sha = shasRef.current[path];
    const result = await putFile(path, `${JSON.stringify(value, null, 2)}\n`, message, sha);
    shasRef.current[path] = result.sha;
  }, []);

  const commitText = useCallback(async (path: string, content: string, message: string, sha?: string) => {
    const result = await putFile(path, content, message, sha);
    shasRef.current[path] = result.sha;
    return result.sha;
  }, []);

  const logout = () => {
    clearTokens();
    setToken('');
    setConnection(null);
    setData(null);
    setAuthError('');
    setRoute({ name: 'dashboard' });
  };

  const toggleTheme = () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('wxb-theme', next);
    } catch {
      /* ignore */
    }
  };

  const api: AdminApi | null = useMemo(() => (data ? {
    data,
    refresh,
    notify,
    commitJson,
    commitText,
    bumpDrafts,
    navigate,
  } : null), [data, refresh, notify, commitJson, commitText, bumpDrafts, navigate]);

  if (!connection) {
    return (
      <>
        {authBusy && !authError ? (
          <div className="center-screen">
            <Spinner />
            <h2>Verifying token…</h2>
            <p>Checking access to WenxuanXu-source.github.io.</p>
          </div>
        ) : (
          <>
            {loadingData && (
              <div className="center-screen" style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'var(--bg)' }}>
                <Spinner />
                <h2>Reading the repository…</h2>
                <p>Loading posts, pages, tags, and media.</p>
              </div>
            )}
            <LoginScreen busy={authBusy} error={authError} onConnect={(value, remember) => void connect(value, remember)} />
          </>
        )}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (loadingData && !data) {
    return (
      <div className="center-screen">
        <Spinner />
        <h2>Reading the repository…</h2>
        <p>Loading posts, pages, tags, and media.</p>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="center-screen">
        <h2>Content could not be loaded</h2>
        <p>{loadError}</p>
        <div className="page-actions">
          <button className="btn btn-solid" type="button" onClick={() => void load()}>Retry</button>
          <button className="btn btn-ghost" type="button" onClick={logout}>Sign out</button>
        </div>
      </div>
    );
  }

  if (!data || !api) return null;

  const title = route.name === 'editor'
    ? (route.kind === 'new' ? 'New essay' : 'Edit essay')
    : TITLES[route.name];

  const navItems: Array<{ group: string; items: Array<{ label: string; name: Route['name']; hash: string; count?: number }> }> = [
    {
      group: 'Websites',
      items: SITES.map((site) => ({
        label: site.kind === 'main' ? 'Main website' : site.name,
        name: site.kind === 'main' ? 'dashboard' : 'archive',
        hash: site.kind === 'main' ? '#/dashboard' : '#/archive',
      })),
    },
    {
      group: 'Main website content',
      items: [
        { label: 'Posts', name: 'posts', hash: '#/posts', count: data.posts.length + draftCount },
        { label: 'Collections', name: 'collections', hash: '#/collections', count: data.collections.length },
        { label: 'Tags', name: 'tags', hash: '#/tags', count: data.tags.length },
        { label: 'Media Library', name: 'media', hash: '#/media', count: data.media.length },
      ],
    },
    {
      group: 'Main website pages',
      items: [
        { label: 'Front Page', name: 'home', hash: '#/home' },
        { label: 'Curriculum Vitae', name: 'cv', hash: '#/cv' },
        { label: 'Online Resources', name: 'resources', hash: '#/resources' },
      ],
    },
    {
      group: 'Main website system',
      items: [
        { label: 'Statistics', name: 'stats', hash: '#/stats' },
        { label: 'Settings', name: 'settings', hash: '#/settings' },
      ],
    },
  ];

  const activeName = route.name === 'editor' ? 'posts' : route.name;

  return (
    <AdminContext.Provider value={api}>
      <div className={`admin-shell${navOpen ? ' nav-open' : ''}`}>
        <aside className="admin-sidebar">
          <a className="admin-brand" href="#/dashboard" onClick={(event) => { event.preventDefault(); navigate('#/dashboard'); }}>
            <span className="name">Wenxuan Xu</span>
            <span className="sub">Administration</span>
          </a>

          <nav className="admin-nav" aria-label="Administration">
            {navItems.map((group) => (
              <div key={group.group}>
                <div className="admin-nav-group">{group.group}</div>
                {group.items.map((item) => (
                  <a
                    key={item.hash}
                    href={item.hash}
                    className={activeName === item.name ? 'active' : ''}
                    onClick={(event) => { event.preventDefault(); navigate(item.hash); }}
                  >
                    <span>{item.label}</span>
                    {typeof item.count === 'number' && <span className="count">{item.count}</span>}
                  </a>
                ))}
              </div>
            ))}
          </nav>

          <div className="admin-sidebar-foot">
            <div className="connection-line">
              <span className="dot ok" />
              <span>{connection.login} · Shared GitHub access</span>
            </div>
            <a href={route.name === 'archive' ? ARCHIVE_SITE.publicUrl : MAIN_SITE.publicUrl} target="_blank" rel="noopener noreferrer">View public site ↗</a>
            <button type="button" onClick={toggleTheme}>Toggle theme</button>
            <button type="button" onClick={logout}>Sign out</button>
          </div>
        </aside>

        <button className="backdrop" type="button" aria-label="Close navigation" onClick={() => setNavOpen(false)} />

        <div className="admin-main">
          <header className="admin-topbar">
            <button className="control nav-toggle" type="button" onClick={() => setNavOpen((open) => !open)} aria-label="Toggle navigation">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"></path></svg>
            </button>
            <h1>{title}</h1>
            <span className="spacer" />
            <button className="btn btn-ghost btn-sm" type="button" onClick={toggleTheme}>Theme</button>
            {route.name !== 'archive' && (
              <>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => void refresh(false)} disabled={refreshing}>
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
                <button className="btn btn-solid btn-sm" type="button" onClick={() => navigate('#/posts/new')}>New post</button>
              </>
            )}
          </header>

          <main className="admin-content">
            {route.name === 'dashboard' && <Dashboard />}
            {route.name === 'archive' && <ArchiveView />}
            {route.name === 'posts' && <PostsView />}
            {route.name === 'editor' && <PostEditor key={`${route.kind}-${route.param || 'new'}`} kind={route.kind} param={route.param} />}
            {route.name === 'collections' && <CollectionsView />}
            {route.name === 'tags' && <TagsView />}
            {route.name === 'media' && <MediaView />}
            {route.name === 'home' && <HomeView />}
            {route.name === 'cv' && <CVView />}
            {route.name === 'resources' && <ResourcesView />}
            {route.name === 'stats' && <StatsView />}
            {route.name === 'settings' && <SettingsView />}
          </main>
        </div>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </AdminContext.Provider>
  );
}
