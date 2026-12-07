import { useState } from 'react';
import { useAdmin } from '../context';
import { LangTabs, MediaPicker } from '../ui';
import DualEditor from '../DualEditor';
import { errorMessage } from '../github';
import { rawUrlFor } from '../media';
import { useDirty } from '../useDirty';
import { LANG_LABEL, type HomeContent, type HomeSection, type Lang } from '../../lib/types';

const SECTION_LABELS: Record<HomeSection, string> = {
  about: 'About',
  interests: 'Research interests',
  latest: 'Latest essays',
  collections: 'Collections',
  resources: 'Featured resources',
  sites: 'Site network',
};

export default function HomeView() {
  const { data, commitJson, refresh, notify } = useAdmin();
  const [lang, setLang] = useState<Lang>('en');
  const [form, setForm] = useState<HomeContent>(() => structuredClone(data.home.en));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [newInterest, setNewInterest] = useState('');
  const [addPost, setAddPost] = useState('');
  const [addResource, setAddResource] = useState('');

  useDirty(dirty);

  const posts = data.posts.filter((file) => file.post.status === 'published' && file.post.visibility === 'public');
  const resources = data.resources[lang].items;

  function changeLang(next: Lang) {
    if (next === lang) return;
    if (dirty && !window.confirm('Discard the unsaved changes to this language version?')) return;
    setLang(next);
    setForm(structuredClone(data.home[next]));
    setDirty(false);
  }

  function update(patch: Partial<HomeContent>) {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  }

  function updateHero(key: keyof HomeContent['hero'], value: string) {
    setForm((current) => ({ ...current, hero: { ...current.hero, [key]: value } }));
    setDirty(true);
  }

  function updateAbout(key: keyof HomeContent['about'], value: string) {
    setForm((current) => ({ ...current, about: { ...current.about, [key]: value } }));
    setDirty(true);
  }

  function move<T>(list: T[], index: number, direction: -1 | 1): T[] {
    const next = [...list];
    const target = index + direction;
    if (target < 0 || target >= next.length) return list;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }

  async function save() {
    setSaving(true);
    try {
      await commitJson(`content/home/${lang}.json`, form, `Update ${lang} front page`);
      await refresh(true);
      setDirty(false);
      notify(`${LANG_LABEL[lang]} front page saved.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = lang === 'en' ? '/' : `/${lang}/`;

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Front Page</h2>
          <p>Each language has an independent version. Content does not need to be a literal translation of the others.</p>
        </div>
        <div className="page-actions">
          {dirty && <span className="status draft">Unsaved changes</span>}
          <a className="btn btn-ghost" href={previewUrl} target="_blank" rel="noopener noreferrer">Preview saved page ↗</a>
          <button className="btn btn-solid" type="button" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : 'Save front page'}
          </button>
        </div>
      </div>

      <LangTabs value={lang} onChange={changeLang} />

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>Hero</h3></div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="h-kicker">Kicker</label>
                <input id="h-kicker" type="text" value={form.hero.kicker} onChange={(event) => updateHero('kicker', event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="h-headline">Headline</label>
                <input id="h-headline" type="text" value={form.hero.headline} onChange={(event) => updateHero('headline', event.target.value)} />
              </div>
              <div className="field span-2">
                <label htmlFor="h-intro">Introduction</label>
                <textarea id="h-intro" rows={3} value={form.hero.intro} onChange={(event) => updateHero('intro', event.target.value)} />
                <span className="field-hint">Inline Markdown is supported.</span>
              </div>
              <div className="field">
                <label htmlFor="h-alt">Portrait alternative text</label>
                <input id="h-alt" type="text" value={form.hero.photoAlt} onChange={(event) => updateHero('photoAlt', event.target.value)} />
              </div>
              <div className="field">
                <label>Portrait</label>
                <div className="featured-image">
                  <img src={rawUrlFor(form.hero.photo)} alt="Portrait preview" style={{ aspectRatio: '4 / 5', maxWidth: '260px' }} />
                  <div className="actions">
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPicker(true)}>Choose image</button>
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => updateHero('photo', '/images/portrait-placeholder.svg')}>Reset</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>About</h3></div>
            <div className="field">
              <label htmlFor="h-about-title">Section title</label>
              <input id="h-about-title" type="text" value={form.about.title} onChange={(event) => updateAbout('title', event.target.value)} />
            </div>
            <DualEditor
              value={form.about.body}
              onChange={(value) => updateAbout('body', value)}
            />
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Research interests</h3></div>
            <div className="field">
              <label htmlFor="h-int-title">Section title</label>
              <input
                id="h-int-title"
                type="text"
                value={form.interests.title}
                onChange={(event) => {
                  setForm((current) => ({ ...current, interests: { ...current.interests, title: event.target.value } }));
                  setDirty(true);
                }}
              />
            </div>
            <div className="sort-list">
              {form.interests.items.map((item, index) => (
                <div className="sort-item" key={`${item}-${index}`}>
                  <span className="num">{String(index + 1).padStart(2, '0')}</span>
                  <input
                    type="text"
                    value={item}
                    onChange={(event) => {
                      const items = [...form.interests.items];
                      items[index] = event.target.value;
                      setForm((current) => ({ ...current, interests: { ...current.interests, items } }));
                      setDirty(true);
                    }}
                  />
                  <span className="actions">
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                      setForm((current) => ({ ...current, interests: { ...current.interests, items: move(current.interests.items, index, -1) } }));
                      setDirty(true);
                    }} aria-label="Move up">↑</button>
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                      setForm((current) => ({ ...current, interests: { ...current.interests, items: move(current.interests.items, index, 1) } }));
                      setDirty(true);
                    }} aria-label="Move down">↓</button>
                    <button className="btn btn-sm btn-danger" type="button" onClick={() => {
                      setForm((current) => ({ ...current, interests: { ...current.interests, items: current.interests.items.filter((_, i) => i !== index) } }));
                      setDirty(true);
                    }} aria-label="Delete">×</button>
                  </span>
                </div>
              ))}
            </div>
            <div className="table-toolbar" style={{ marginTop: '0.8rem', marginBottom: 0 }}>
              <input type="text" value={newInterest} placeholder="Add an interest" onChange={(event) => setNewInterest(event.target.value)} />
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
                const value = newInterest.trim();
                if (!value) return;
                setForm((current) => ({ ...current, interests: { ...current.interests, items: [...current.interests.items, value] } }));
                setNewInterest('');
                setDirty(true);
              }}>Add</button>
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Featured essays</h3></div>
            <p className="field-hint" style={{ marginTop: 0 }}>If none are selected, the latest published essays appear automatically.</p>
            <div className="sort-list">
              {form.featuredPosts.map((slug, index) => {
                const file = data.posts.find((item) => item.post.slug === slug);
                return (
                  <div className="sort-item" key={slug}>
                    <span className="num">{String(index + 1).padStart(2, '0')}</span>
                    <span className="small">{file ? file.post.title : `${slug} (missing)`}</span>
                    <span className="actions">
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredPosts: move(current.featuredPosts, index, -1) }));
                        setDirty(true);
                      }} aria-label="Move up">↑</button>
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredPosts: move(current.featuredPosts, index, 1) }));
                        setDirty(true);
                      }} aria-label="Move down">↓</button>
                      <button className="btn btn-sm btn-danger" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredPosts: current.featuredPosts.filter((value) => value !== slug) }));
                        setDirty(true);
                      }} aria-label="Remove">×</button>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="table-toolbar" style={{ marginTop: '0.8rem', marginBottom: 0 }}>
              <select value={addPost} onChange={(event) => setAddPost(event.target.value)}>
                <option value="">Choose an essay…</option>
                {posts.filter((file) => !form.featuredPosts.includes(file.post.slug)).map((file) => (
                  <option key={file.post.slug} value={file.post.slug}>{file.post.title}</option>
                ))}
              </select>
              <button className="btn btn-ghost btn-sm" type="button" disabled={!addPost} onClick={() => {
                setForm((current) => ({ ...current, featuredPosts: [...current.featuredPosts, addPost] }));
                setAddPost('');
                setDirty(true);
              }}>Add</button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Featured collections</h3></div>
            <div className="checkbox-row" style={{ flexDirection: 'column', gap: '0.45rem' }}>
              {data.collections.map((collection) => (
                <label className="check" key={collection.id}>
                  <input
                    type="checkbox"
                    checked={form.featuredCollections.includes(collection.id)}
                    onChange={(event) => {
                      const next = event.target.checked
                        ? [...form.featuredCollections, collection.id]
                        : form.featuredCollections.filter((id) => id !== collection.id);
                      update({ featuredCollections: next });
                    }}
                  />
                  {collection.title}
                </label>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Featured resources</h3></div>
            <div className="sort-list">
              {form.featuredResources.map((id, index) => {
                const item = resources.find((resource) => resource.id === id);
                return (
                  <div className="sort-item" key={id}>
                    <span className="num">{String(index + 1).padStart(2, '0')}</span>
                    <span className="small">{item ? item.name : `${id} (missing)`}</span>
                    <span className="actions">
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredResources: move(current.featuredResources, index, -1) }));
                        setDirty(true);
                      }} aria-label="Move up">↑</button>
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredResources: move(current.featuredResources, index, 1) }));
                        setDirty(true);
                      }} aria-label="Move down">↓</button>
                      <button className="btn btn-sm btn-danger" type="button" onClick={() => {
                        setForm((current) => ({ ...current, featuredResources: current.featuredResources.filter((value) => value !== id) }));
                        setDirty(true);
                      }} aria-label="Remove">×</button>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="table-toolbar" style={{ marginTop: '0.8rem', marginBottom: 0 }}>
              <select value={addResource} onChange={(event) => setAddResource(event.target.value)}>
                <option value="">Choose a resource…</option>
                {resources.filter((item) => !form.featuredResources.includes(item.id)).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <button className="btn btn-ghost btn-sm" type="button" disabled={!addResource} onClick={() => {
                setForm((current) => ({ ...current, featuredResources: [...current.featuredResources, addResource] }));
                setAddResource('');
                setDirty(true);
              }}>Add</button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Section order</h3></div>
            <div className="sort-list">
              {form.sections.map((section, index) => (
                <div className="sort-item" key={section}>
                  <span className="num">{String(index + 1).padStart(2, '0')}</span>
                  <span className="small">{SECTION_LABELS[section]}</span>
                  <span className="actions">
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                      setForm((current) => ({ ...current, sections: move(current.sections, index, -1) }));
                      setDirty(true);
                    }} aria-label="Move up">↑</button>
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => {
                      setForm((current) => ({ ...current, sections: move(current.sections, index, 1) }));
                      setDirty(true);
                    }} aria-label="Move down">↓</button>
                  </span>
                </div>
              ))}
            </div>
            <p className="field-hint">Sections with no content are omitted automatically on the public page.</p>
          </div>
        </div>
      </div>

      {picker && (
        <MediaPicker
          media={data.media}
          selectLabel="Use as portrait"
          onSelect={(url) => { updateHero('photo', url); setPicker(false); }}
          onUploaded={() => { void refresh(true); }}
          onClose={() => setPicker(false)}
        />
      )}
    </>
  );
}
