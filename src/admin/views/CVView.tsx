import { useState } from 'react';
import { useAdmin } from '../context';
import { LangTabs, MediaPicker } from '../ui';
import DualEditor from '../DualEditor';
import { errorMessage } from '../github';
import { useDirty } from '../useDirty';
import { LANG_LABEL, type CVContent, type Lang } from '../../lib/types';

export default function CVView() {
  const { data, commitJson, refresh, notify } = useAdmin();
  const [lang, setLang] = useState<Lang>('en');
  const [form, setForm] = useState<CVContent>(() => structuredClone(data.cv.en));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);

  useDirty(dirty);

  function changeLang(next: Lang) {
    if (next === lang) return;
    if (dirty && !window.confirm('Discard the unsaved changes to this language version?')) return;
    setLang(next);
    setForm(structuredClone(data.cv[next]));
    setDirty(false);
  }

  function update(patch: Partial<CVContent>) {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  }

  function updateSection(id: string, patch: { title?: string; body?: string }) {
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section) => (section.id === id ? { ...section, ...patch } : section)),
    }));
    setDirty(true);
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...form.sections];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ sections: next });
  }

  async function save() {
    setSaving(true);
    try {
      await commitJson(`content/cv/${lang}.json`, form, `Update ${lang} curriculum vitae`);
      await refresh(true);
      setDirty(false);
      notify(`${LANG_LABEL[lang]} CV saved.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = lang === 'en' ? '/cv/' : `/${lang}/cv/`;

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Curriculum Vitae</h2>
          <p>Sections are freely structured. Each language version is edited independently, and a PDF may be attached separately.</p>
        </div>
        <div className="page-actions">
          {dirty && <span className="status draft">Unsaved changes</span>}
          <a className="btn btn-ghost" href={previewUrl} target="_blank" rel="noopener noreferrer">Preview saved CV ↗</a>
          <button className="btn btn-solid" type="button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save CV'}</button>
        </div>
      </div>

      <LangTabs value={lang} onChange={changeLang} />

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>Header</h3></div>
            <div className="field">
              <label htmlFor="cv-title">Page title</label>
              <input id="cv-title" type="text" value={form.title} onChange={(event) => update({ title: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="cv-intro">Introduction</label>
              <textarea id="cv-intro" rows={3} value={form.intro} onChange={(event) => update({ intro: event.target.value })} />
              <span className="field-hint">Inline Markdown is supported. This text also becomes the page description.</span>
            </div>
          </div>

          {form.sections.map((section, index) => (
            <div className="section-editor" key={section.id}>
              <header>
                <span className="mono">#{section.id}</span>
                <input
                  type="text"
                  value={section.title}
                  aria-label="Section title"
                  onChange={(event) => updateSection(section.id, { title: event.target.value })}
                />
                <span className="actions" style={{ display: 'flex', gap: '0.2rem' }}>
                  <button className="btn btn-sm btn-ghost" type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up">↑</button>
                  <button className="btn btn-sm btn-ghost" type="button" onClick={() => move(index, 1)} disabled={index === form.sections.length - 1} aria-label="Move down">↓</button>
                  <button className="btn btn-sm btn-danger" type="button" onClick={() => {
                    if (!window.confirm(`Delete the section “${section.title}”?`)) return;
                    update({ sections: form.sections.filter((item) => item.id !== section.id) });
                  }}>Delete</button>
                </span>
              </header>
              <div className="section-body">
                <DualEditor
                  value={section.body}
                  onChange={(value) => updateSection(section.id, { body: value })}
                />
              </div>
            </div>
          ))}

          <button className="btn btn-ghost" type="button" onClick={() => {
            const id = `section-${Date.now().toString(36)}`;
            update({ sections: [...form.sections, { id, title: 'New section', body: '' }] });
          }}>Add section</button>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>PDF attachment</h3></div>
            <p className="field-hint" style={{ marginTop: 0 }}>
              The PDF is an independent attachment; it is not generated from this page. Each language can point to a different file.
            </p>
            <div className="field">
              <label htmlFor="cv-pdf-label">Link label</label>
              <input id="cv-pdf-label" type="text" value={form.pdf.label} onChange={(event) => update({ pdf: { ...form.pdf, label: event.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="cv-pdf-url">PDF URL</label>
              <input id="cv-pdf-url" type="text" value={form.pdf.url} placeholder="/uploads/… or https://…" onChange={(event) => update({ pdf: { ...form.pdf, url: event.target.value } })} />
            </div>
            <div className="page-actions">
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPicker(true)}>Choose PDF</button>
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => update({ pdf: { ...form.pdf, url: '' } })}>Remove</button>
              {form.pdf.url && <a className="btn btn-sm btn-ghost" href={form.pdf.url} target="_blank" rel="noopener noreferrer">Open ↗</a>}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Notes</h3></div>
            <p className="small muted" style={{ marginTop: 0 }}>
              Section identifiers are used for anchors (for example <span className="mono">/cv/#education</span>).
              Renaming a section keeps its identifier; to change an anchor, create a new section and remove the old one.
            </p>
            <p className="small muted">
              To restructure the CV, add, reorder, rename, or delete sections. Nothing is fixed in a template.
            </p>
          </div>
        </div>
      </div>

      {picker && (
        <MediaPicker
          media={data.media}
          selectLabel="Use as CV attachment"
          onSelect={(url) => { update({ pdf: { ...form.pdf, url } }); setPicker(false); }}
          onUploaded={() => { void refresh(true); }}
          onClose={() => setPicker(false)}
        />
      )}
    </>
  );
}
