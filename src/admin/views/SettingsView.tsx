import { useEffect, useState } from 'react';
import { useAdmin } from '../context';
import { MediaPicker } from '../ui';
import { LANG_LABEL, LANGS, type Lang, type SiteSettings } from '../../lib/types';
import { errorMessage } from '../github';
import { rawUrlFor } from '../media';
import { useDirty } from '../useDirty';
import { listBackups, listDrafts, type BackupRecord, type DraftRecord } from '../db';
import { formatDateTime } from '../../lib/url';

export default function SettingsView() {
  const { data, commitJson, refresh, notify } = useAdmin();
  const [form, setForm] = useState<SiteSettings>(() => {
    const initial = structuredClone(data.settings);
    initial.titles = initial.titles || { en: initial.title, zh: initial.title, ja: initial.title };
    initial.displayNames = initial.displayNames || { en: initial.displayName, zh: initial.displayName, ja: initial.displayName };
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);

  useDirty(dirty);

  useEffect(() => {
    listDrafts().then(setDrafts).catch(() => setDrafts([]));
    listBackups().then(setBackups).catch(() => setBackups([]));
  }, []);

  function download(name: string, content: string, type = 'application/json') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function update<K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function updateLang(key: 'descriptions' | 'footer' | 'titles' | 'displayNames', lang: Lang, value: string) {
    setForm((current) => ({ ...current, [key]: { ...current[key], [lang]: value } }));
    setDirty(true);
  }

  async function save() {
    if (!form.title.trim() || !form.displayName.trim()) {
      notify('Website title and display name are required.', 'error');
      return;
    }
    if (LANGS.some((lang) => !form.titles[lang]?.trim() || !form.displayNames[lang]?.trim())) {
      notify('Every language needs a site title and display name.', 'error');
      return;
    }
    if (form.github && !/^https?:\/\//.test(form.github)) {
      notify('The GitHub link must start with http:// or https://.', 'error');
      return;
    }
    setSaving(true);
    try {
      await commitJson('content/site.json', form, 'Update site settings');
      await refresh(true);
      setDirty(false);
      notify('Settings saved. The site will redeploy.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Settings</h2>
          <p>Identity, defaults, footer text, and optional analytics. Ordinary content changes should not require editing source code.</p>
        </div>
        <div className="page-actions">
          {dirty && <span className="status draft">Unsaved changes</span>}
          <button className="btn btn-ghost" type="button" onClick={() => { const reset = structuredClone(data.settings); reset.titles = reset.titles || { en: reset.title, zh: reset.title, ja: reset.title }; reset.displayNames = reset.displayNames || { en: reset.displayName, zh: reset.displayName, ja: reset.displayName }; setForm(reset); setDirty(false); }}>Reset</button>
          <button className="btn btn-solid" type="button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
        </div>
      </div>

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>Identity</h3></div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="s-title">Website title</label>
                <input id="s-title" type="text" value={form.title} onChange={(event) => update('title', event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="s-name">Display name</label>
                <input id="s-name" type="text" value={form.displayName} onChange={(event) => update('displayName', event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="s-email">Contact email</label>
                <input id="s-email" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="Optional" />
              </div>
              <div className="field">
                <label htmlFor="s-github">GitHub profile</label>
                <input id="s-github" type="url" value={form.github} onChange={(event) => update('github', event.target.value)} placeholder="https://github.com/…" />
              </div>
            </div>
            <p className="field-hint">Empty contact or GitHub fields are omitted from the footer. Nothing is invented on your behalf.</p>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Localized identity</h3></div>
            {LANGS.map((lang) => (
              <div className="form-grid" key={lang} style={{ marginBottom: '0.6rem' }}>
                <div className="field">
                  <label htmlFor={`title-${lang}`}>{LANG_LABEL[lang]} site title</label>
                  <input
                    id={`title-${lang}`}
                    type="text"
                    value={form.titles[lang] || ''}
                    onChange={(event) => updateLang('titles', lang, event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`name-${lang}`}>{LANG_LABEL[lang]} display name</label>
                  <input
                    id={`name-${lang}`}
                    type="text"
                    value={form.displayNames[lang] || ''}
                    onChange={(event) => updateLang('displayNames', lang, event.target.value)}
                  />
                </div>
              </div>
            ))}
            <p className="field-hint">Used in the header, footer, page titles, and structured data for each interface language.</p>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Descriptions</h3></div>
            {LANGS.map((lang) => (
              <div className="field" key={lang}>
                <label htmlFor={`desc-${lang}`}>{LANG_LABEL[lang]}</label>
                <textarea
                  id={`desc-${lang}`}
                  rows={2}
                  value={form.descriptions[lang]}
                  onChange={(event) => updateLang('descriptions', lang, event.target.value)}
                />
              </div>
            ))}
            <p className="field-hint">Used for the home page description and as a fallback meta description.</p>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Footer text</h3></div>
            {LANGS.map((lang) => (
              <div className="field" key={lang}>
                <label htmlFor={`footer-${lang}`}>{LANG_LABEL[lang]}</label>
                <textarea
                  id={`footer-${lang}`}
                  rows={2}
                  value={form.footer[lang]}
                  onChange={(event) => updateLang('footer', lang, event.target.value)}
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Defaults</h3></div>
            <div className="field">
              <label htmlFor="s-lang">Default interface language</label>
              <select id="s-lang" value={form.defaultLanguage} onChange={(event) => update('defaultLanguage', event.target.value as Lang)}>
                {LANGS.map((lang) => <option key={lang} value={lang}>{LANG_LABEL[lang]}</option>)}
              </select>
              <span className="field-hint">New visitors see this language at the root URL.</span>
            </div>
            <div className="field">
              <label htmlFor="s-theme">Default theme</label>
              <select id="s-theme" value={form.defaultTheme} onChange={(event) => update('defaultTheme', event.target.value as SiteSettings['defaultTheme'])}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
              <span className="field-hint">Visitors’ saved preferences override this value.</span>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Default cover</h3></div>
            <div className="featured-image">
              <img src={rawUrlFor(form.defaultCover)} alt="Default cover" />
              <div className="actions">
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPicker(true)}>Choose</button>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => { update('defaultCover', '/images/default-cover.svg'); }}>Reset</button>
              </div>
            </div>
            <p className="field-hint" style={{ marginTop: '0.6rem' }}>Used when an essay has no featured image. SVG and raster images are supported.</p>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Visitor analytics</h3></div>
            <div className="field">
              <label htmlFor="s-analytics">Cloudflare Web Analytics token</label>
              <input
                id="s-analytics"
                type="text"
                value={form.analytics.cloudflareToken}
                onChange={(event) => update('analytics', { cloudflareToken: event.target.value })}
                placeholder="Leave empty to disable"
              />
            </div>
            <p className="field-hint">
              When a token is present, the Cloudflare beacon is added to public pages. The site works
              without it. Visitor figures are not copied into this dashboard — use the Cloudflare
              dashboard for traffic data.
            </p>
            <p className="small">
              <a href="https://dash.cloudflare.com" target="_blank" rel="noopener noreferrer">Open Cloudflare ↗</a>
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Local drafts and backups</h3>
          <div className="page-actions">
            <button
              className="btn btn-sm btn-ghost"
              type="button"
              disabled={drafts.length === 0 && backups.length === 0}
              onClick={() => download(
                `wenxuanxu-local-backup-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ exportedAt: new Date().toISOString(), drafts, backups }, null, 2),
              )}
            >
              Export all as JSON
            </button>
          </div>
        </div>
        <p className="field-hint" style={{ marginTop: 0 }}>
          {drafts.length} draft{drafts.length === 1 ? '' : 's'}, {backups.length} backup{backups.length === 1 ? '' : 's'}.
          These exist only in this browser and are never uploaded. Export them before clearing site data.
        </p>
        {backups.length > 0 && (
          <div className="table-wrap" style={{ border: 0, marginTop: '0.8rem' }}>
            <table className="data-table">
              <thead><tr><th>Backup</th><th>Saved</th><th /></tr></thead>
              <tbody>
                {backups.slice(0, 12).map((backup) => (
                  <tr key={backup.id}>
                    <td className="title-cell">{backup.title}<small>{backup.kind}</small></td>
                    <td>{formatDateTime(backup.savedAt)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn-sm btn-ghost"
                          type="button"
                          onClick={() => download(
                            `${backup.title.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '') || 'post'}.md`,
                            backup.content,
                            'text/markdown',
                          )}
                        >
                          Download
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {picker && (
        <MediaPicker
          media={data.media}
          selectLabel="Use as default cover"
          onSelect={(url) => { update('defaultCover', url); setPicker(false); }}
          onUploaded={() => { void refresh(true); }}
          onClose={() => setPicker(false)}
        />
      )}
    </>
  );
}
