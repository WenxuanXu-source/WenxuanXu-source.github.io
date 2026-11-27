import { useMemo, useState } from 'react';
import { useAdmin } from '../context';
import { LangTabs, MediaPicker, Modal } from '../ui';
import { errorMessage } from '../github';
import { rawUrlFor } from '../media';
import { useDirty } from '../useDirty';
import { LANG_LABEL, LANGS, type Lang, type ResourceCategory, type ResourceItem, type ResourcesContent } from '../../lib/types';
import { formatDate, slugify } from '../../lib/url';

function validUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function uniqueId(base: string, items: ResourceItem[]): string {
  const root = slugify(base) || `resource-${Date.now().toString(36)}`;
  let id = root;
  let counter = 2;
  while (items.some((item) => item.id === id)) {
    id = `${root}-${counter}`;
    counter += 1;
  }
  return id;
}

export default function ResourcesView() {
  const { data, commitJson, refresh, notify } = useAdmin();
  const [lang, setLang] = useState<Lang>('en');
  const [form, setForm] = useState<ResourcesContent>(() => structuredClone(data.resources.en));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState<{ item: ResourceItem; isNew: boolean } | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ResourceItem | null>(null);

  useDirty(dirty);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return form.items;
    return form.items.filter((item) => (
      `${item.name} ${item.description} ${item.tags.join(' ')} ${item.category}`.toLowerCase().includes(term)
    ));
  }, [form.items, query]);

  function changeLang(next: Lang) {
    if (next === lang) return;
    if (dirty && !window.confirm('Discard the unsaved changes to this language version?')) return;
    setLang(next);
    setForm(structuredClone(data.resources[next]));
    setDirty(false);
    setQuery('');
  }

  function update(patch: Partial<ResourcesContent>) {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  }

  function updateCategory(id: string, patch: Partial<ResourceCategory>) {
    update({ categories: form.categories.map((category) => (category.id === id ? { ...category, ...patch } : category)) });
  }

  function moveCategory(index: number, direction: -1 | 1) {
    const next = [...form.categories];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ categories: next });
  }

  function addCategory() {
    const name = newCategory.name.trim();
    if (!name) return;
    const id = slugify(name) || `category-${Date.now().toString(36)}`;
    if (form.categories.some((category) => category.id === id)) {
      notify('A category with this identifier already exists.', 'error');
      return;
    }
    update({ categories: [...form.categories, { id, name, description: newCategory.description.trim() }] });
    setNewCategory({ name: '', description: '' });
  }

  function removeCategory(category: ResourceCategory) {
    const used = form.items.filter((item) => item.category === category.id).length;
    if (used > 0) {
      notify(`Move or delete the ${used} resource(s) in this category first.`, 'error');
      return;
    }
    if (!window.confirm(`Delete the category “${category.name}”?`)) return;
    update({ categories: form.categories.filter((item) => item.id !== category.id) });
  }

  function moveItem(index: number, direction: -1 | 1) {
    const next = [...form.items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ items: next });
  }

  function saveItem() {
    if (!editing) return;
    const item = editing.item;
    if (!item.name.trim()) { notify('A resource name is required.', 'error'); return; }
    if (!validUrl(item.url)) { notify('The resource URL must start with http:// or https://.', 'error'); return; }
    if (!form.categories.some((category) => category.id === item.category)) {
      notify('Choose a category for this resource.', 'error');
      return;
    }
    const items = editing.isNew
      ? [...form.items, item]
      : form.items.map((existing) => (existing.id === item.id ? item : existing));
    update({ items });
    setEditing(null);
  }

  function removeItem(item: ResourceItem) {
    update({ items: form.items.filter((existing) => existing.id !== item.id) });
    setConfirmDelete(null);
  }

  async function save() {
    const badUrl = form.items.find((item) => !validUrl(item.url));
    if (badUrl) { notify(`Fix the URL for “${badUrl.name}”.`, 'error'); return; }
    const missingCategory = form.items.find((item) => !form.categories.some((category) => category.id === item.category));
    if (missingCategory) { notify(`“${missingCategory.name}” points to a missing category.`, 'error'); return; }
    setSaving(true);
    try {
      await commitJson(`content/resources/${lang}.json`, form, `Update ${lang} online resources`);
      await refresh(true);
      setDirty(false);
      notify(`${LANG_LABEL[lang]} resources saved.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = lang === 'en' ? '/resources/' : `/${lang}/resources/`;

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Online Resources</h2>
          <p>Categories, entries, and descriptions are independent per interface language. Order here controls the order on the page.</p>
        </div>
        <div className="page-actions">
          {dirty && <span className="status draft">Unsaved changes</span>}
          <a className="btn btn-ghost" href={previewUrl} target="_blank" rel="noopener noreferrer">Preview saved page ↗</a>
          <button className="btn btn-solid" type="button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save resources'}</button>
        </div>
      </div>

      <LangTabs value={lang} onChange={changeLang} />

      <div className="panel">
        <div className="panel-head"><h3>Page header</h3></div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="r-title">Title</label>
            <input id="r-title" type="text" value={form.title} onChange={(event) => update({ title: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="r-intro">Introduction</label>
            <input id="r-intro" type="text" value={form.intro} onChange={(event) => update({ intro: event.target.value })} />
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h3>Resources ({form.items.length})</h3>
              <div className="page-actions">
                <input type="search" placeholder="Search entries…" value={query} onChange={(event) => setQuery(event.target.value)} style={{ width: '200px' }} />
                <button className="btn btn-sm btn-solid" type="button" onClick={() => {
                  if (form.categories.length === 0) { notify('Create a category first.', 'error'); return; }
                  setEditing({
                    isNew: true,
                    item: {
                      id: uniqueId('resource', form.items),
                      name: '',
                      url: '',
                      description: '',
                      category: form.categories[0].id,
                      tags: [],
                      language: 'multi',
                      image: '',
                      notes: '',
                      addedAt: '',
                      featured: false,
                    },
                  });
                }}>Add resource</button>
              </div>
            </div>

            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table">
                <thead>
                  <tr><th>Name</th><th>Category</th><th>Language</th><th>Added</th><th /></tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={5}><span className="small muted">No resources match this filter.</span></td></tr>
                  )}
                  {filtered.map((item) => {
                    const index = form.items.findIndex((entry) => entry.id === item.id);
                    const category = form.categories.find((entry) => entry.id === item.category);
                    return (
                      <tr key={item.id}>
                        <td className="title-cell">
                          {item.name}
                          <small>{item.url}</small>
                        </td>
                        <td>{category?.name || item.category}</td>
                        <td><span className="status">{item.language === 'multi' ? 'MULTI' : item.language.toUpperCase()}</span></td>
                        <td>{item.addedAt ? formatDate(item.addedAt, 'en', { month: 'short' }) : <span className="muted">—</span>}</td>
                        <td>
                          <div className="row-actions">
                            <button className="btn btn-sm btn-ghost" type="button" onClick={() => moveItem(index, -1)} disabled={index <= 0} aria-label="Move up">↑</button>
                            <button className="btn btn-sm btn-ghost" type="button" onClick={() => moveItem(index, 1)} disabled={index === form.items.length - 1} aria-label="Move down">↓</button>
                            <button className="btn btn-sm btn-ghost" type="button" onClick={() => setEditing({ item: structuredClone(item), isNew: false })}>Edit</button>
                            <button className="btn btn-sm btn-danger" type="button" onClick={() => setConfirmDelete(item)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-head"><h3>Categories</h3></div>
            <div className="sort-list">
              {form.categories.map((category, index) => {
                const count = form.items.filter((item) => item.category === category.id).length;
                return (
                  <div key={category.id} style={{ border: '1px solid var(--line)', padding: '0.6rem', background: 'var(--bg)' }}>
                    <div className="table-toolbar" style={{ marginBottom: '0.4rem' }}>
                      <input type="text" value={category.name} onChange={(event) => updateCategory(category.id, { name: event.target.value })} aria-label="Category name" />
                      <span className="small muted">{count}</span>
                      <div className="row-actions">
                        <button className="btn btn-sm btn-ghost" type="button" onClick={() => moveCategory(index, -1)} disabled={index === 0} aria-label="Move up">↑</button>
                        <button className="btn btn-sm btn-ghost" type="button" onClick={() => moveCategory(index, 1)} disabled={index === form.categories.length - 1} aria-label="Move down">↓</button>
                        <button className="btn btn-sm btn-danger" type="button" onClick={() => removeCategory(category)}>×</button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={category.description}
                      placeholder="Category description"
                      onChange={(event) => updateCategory(category.id, { description: event.target.value })}
                      aria-label="Category description"
                    />
                  </div>
                );
              })}
            </div>
            <div className="divider" />
            <div className="field">
              <label htmlFor="cat-name">New category</label>
              <input id="cat-name" type="text" value={newCategory.name} placeholder="Name" onChange={(event) => setNewCategory({ ...newCategory, name: event.target.value })} />
            </div>
            <div className="field">
              <input type="text" value={newCategory.description} placeholder="Short description" onChange={(event) => setNewCategory({ ...newCategory, description: event.target.value })} aria-label="New category description" />
            </div>
            <button className="btn btn-ghost btn-sm" type="button" onClick={addCategory} disabled={!newCategory.name.trim()}>Add category</button>
          </div>
        </div>
      </div>

      {editing && (
        <Modal
          title={editing.isNew ? 'New resource' : `Edit ${editing.item.name || 'resource'}`}
          wide
          onClose={() => setEditing(null)}
          footer={(
            <>
              <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-solid" type="button" onClick={saveItem}>Apply to page</button>
            </>
          )}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ri-name">Resource name</label>
              <input id="ri-name" type="text" value={editing.item.name} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, name: event.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="ri-url">URL</label>
              <input id="ri-url" type="url" value={editing.item.url} placeholder="https://…" onChange={(event) => setEditing({ ...editing, item: { ...editing.item, url: event.target.value } })} />
            </div>
            <div className="field span-2">
              <label htmlFor="ri-desc">Description</label>
              <textarea id="ri-desc" rows={3} value={editing.item.description} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, description: event.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="ri-cat">Category</label>
              <select id="ri-cat" value={editing.item.category} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, category: event.target.value } })}>
                {form.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ri-lang">Language</label>
              <select id="ri-lang" value={editing.item.language} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, language: event.target.value as ResourceItem['language'] } })}>
                <option value="multi">Multilingual</option>
                {LANGS.map((item) => <option key={item} value={item}>{LANG_LABEL[item]}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ri-tags">Tags</label>
              <input
                id="ri-tags"
                type="text"
                value={editing.item.tags.join(', ')}
                placeholder="Full text, Reference"
                onChange={(event) => setEditing({
                  ...editing,
                  item: { ...editing.item, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean) },
                })}
              />
            </div>
            <div className="field">
              <label htmlFor="ri-added">Date added</label>
              <input id="ri-added" type="date" value={editing.item.addedAt} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, addedAt: event.target.value } })} />
            </div>
            <div className="field span-2">
              <label htmlFor="ri-notes">Notes</label>
              <textarea id="ri-notes" rows={2} value={editing.item.notes} onChange={(event) => setEditing({ ...editing, item: { ...editing.item, notes: event.target.value } })} />
            </div>
            <div className="field">
              <label>Logo or image</label>
              <div className="featured-image">
                {editing.item.image
                  ? <img src={rawUrlFor(editing.item.image)} alt="Resource" />
                  : <div className="editor-empty">No image selected</div>}
                <div className="actions">
                  <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPicker(true)}>Choose</button>
                  <button className="btn btn-sm btn-ghost" type="button" onClick={() => setEditing({ ...editing, item: { ...editing.item, image: '' } })}>Clear</button>
                </div>
              </div>
            </div>
            <div className="field">
              <label>Options</label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={editing.item.featured}
                  onChange={(event) => setEditing({ ...editing, item: { ...editing.item, featured: event.target.checked } })}
                />
                Featured resource
              </label>
              <span className="field-hint">Identifier: <span className="mono">{editing.item.id}</span></span>
            </div>
          </div>
        </Modal>
      )}

      {picker && editing && (
        <MediaPicker
          media={data.media}
          selectLabel="Use as resource image"
          onSelect={(url) => { setEditing({ ...editing, item: { ...editing.item, image: url } }); setPicker(false); }}
          onUploaded={() => { void refresh(true); }}
          onClose={() => setPicker(false)}
        />
      )}

      {confirmDelete && (
        <Modal
          title="Delete resource"
          onClose={() => setConfirmDelete(null)}
          footer={(
            <>
              <button className="btn btn-ghost" type="button" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="btn btn-danger" type="button" onClick={() => removeItem(confirmDelete)}>Delete entry</button>
            </>
          )}
        >
          <p>Remove <strong>{confirmDelete.name}</strong> from this language version?</p>
          <p className="small muted">The change is local until you press “Save resources”.</p>
        </Modal>
      )}
    </>
  );
}
