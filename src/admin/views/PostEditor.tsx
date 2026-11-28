import { useEffect, useMemo, useRef, useState } from 'react';
import { useAdmin } from '../context';
import { ConfirmModal, MediaPicker, PreviewModal } from '../ui';
import DualEditor from '../DualEditor';
import { addBackup, deleteDraft, getDraft, putDraft, type DraftRecord } from '../db';
import { deleteFile, errorMessage } from '../github';
import { emptyMeta, isValidSlug, serializePost } from '../posts';
import { detachPostReferences } from '../data';
import { toExcerpt } from '../../lib/markdown';
import { LANG_LABEL, LANGS, type Lang, type PostMeta } from '../../lib/types';
import { formatDateTime, slugify, todayISO } from '../../lib/url';
import { useDirty } from '../useDirty';
import { rawUrlFor } from '../media';

interface Props {
  kind: 'new' | 'edit' | 'draft';
  param?: string;
}

function newDraftId() {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
  return `new-${random}`;
}

export default function PostEditor({ kind, param }: Props) {
  const { data, commitText, commitJson, refresh, notify, bumpDrafts, navigate } = useAdmin();
  const existing = kind === 'edit' ? data.posts.find((file) => file.post.slug === param) : undefined;

  const [meta, setMeta] = useState<PostMeta>(() => (existing ? { ...existing.post } : emptyMeta('en')));
  const [body, setBody] = useState(existing?.post.body ?? '');
  const [originalSlug, setOriginalSlug] = useState(existing?.post.slug ?? '');
  const [fileSha, setFileSha] = useState(existing?.sha ?? '');
  const [loaded, setLoaded] = useState(kind !== 'draft');
  const [loadError, setLoadError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [picker, setPicker] = useState(false);
  const [preview, setPreview] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localDraft, setLocalDraft] = useState<DraftRecord | null>(null);

  const draftId = useRef(kind === 'draft' ? (param as string) : kind === 'edit' ? `post:${param}` : newDraftId());
  const slugTouched = useRef(Boolean(existing?.post.slug) || kind === 'draft');
  const metaRef = useRef(meta);
  const bodyRef = useRef(body);
  const originalSlugRef = useRef(originalSlug);
  const fileShaRef = useRef(fileSha);
  const loadedRef = useRef(loaded);
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(false);

  metaRef.current = meta;
  bodyRef.current = body;
  originalSlugRef.current = originalSlug;
  fileShaRef.current = fileSha;
  loadedRef.current = loaded;
  dirtyRef.current = dirty;

  useDirty(dirty);

  useEffect(() => {
    if (kind === 'draft' && param) {
      getDraft(param)
        .then((record) => {
          if (!record) {
            setLoadError('This local draft could not be found. It may have been discarded in another tab.');
          } else {
            setMeta(record.meta);
            setBody(record.body);
            setOriginalSlug(record.originalSlug);
            setFileSha(record.baseSha);
            setSavedAt(record.savedAt);
          }
          setLoaded(true);
        })
        .catch((draftError: Error) => {
          setLoadError(draftError.message);
          setLoaded(true);
        });
    }
  }, [kind, param]);

  useEffect(() => {
    if (kind !== 'edit' || !existing) return;
    getDraft(draftId.current)
      .then((record) => { if (record) setLocalDraft(record); })
      .catch(() => undefined);
  }, [kind, existing]);

  useEffect(() => {
    if (!dirty || !loaded) return undefined;
    const timer = window.setTimeout(() => { void persistDraft(false); }, 1500);
    return () => window.clearTimeout(timer);
    // persistDraft reads current values from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, body, dirty, loaded]);

  useEffect(() => () => {
    if (dirtyRef.current && loadedRef.current) void persistDraft(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function persistDraft(report: boolean) {
    if (savingRef.current) return;
    const currentMeta = metaRef.current;
    const currentBody = bodyRef.current;
    if (!currentMeta.title.trim() && !currentBody.trim() && !currentMeta.slug.trim()) {
      if (report) notify('Nothing to save yet.', 'error');
      return;
    }
    savingRef.current = true;
    try {
      const now = new Date().toISOString();
      const record: DraftRecord = {
        id: draftId.current,
        savedAt: now,
        meta: { ...currentMeta },
        body: currentBody,
        originalSlug: originalSlugRef.current,
        originalPath: originalSlugRef.current ? `content/posts/${originalSlugRef.current}.md` : '',
        baseSha: fileShaRef.current,
      };
      await putDraft(record);
      setSavedAt(now);
      setDirty(false);
      bumpDrafts();
      if (report) notify('Draft saved in this browser.', 'success');
    } catch (draftError) {
      notify(errorMessage(draftError), 'error');
    } finally {
      savingRef.current = false;
    }
  }

  function markChanged() {
    setDirty(true);
    setError('');
  }

  function changeTitle(value: string) {
    setMeta((current) => ({
      ...current,
      title: value,
      slug: slugTouched.current ? current.slug : slugify(value),
    }));
    markChanged();
  }

  function changeLanguage(value: Lang) {
    if (value === meta.language) return;
    if (body.trim() && !window.confirm('Changing the language updates the article metadata only. The text itself is not translated. Continue?')) return;
    setMeta((current) => ({ ...current, language: value }));
    markChanged();
  }

  function addTag() {
    const value = tagInput.trim().replace(/,$/, '').trim();
    if (!value) return;
    if (meta.tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      setTagInput('');
      return;
    }
    setMeta((current) => ({ ...current, tags: [...current.tags, value] }));
    setTagInput('');
    markChanged();
  }

  function validateForPublish(): string | null {
    if (!meta.title.trim()) return 'An essay needs a title before it can be published.';
    if (!isValidSlug(meta.slug.trim())) return 'The slug may contain letters, numbers, and hyphens only (CJK characters are allowed).';
    const collision = data.posts.find((file) => file.post.slug === meta.slug.trim() && file.post.slug !== originalSlug);
    if (collision) return `Another essay already uses the slug “${meta.slug}”. Choose a different one.`;
    if (!meta.publishedAt) return 'Set a publication date. Creation and publication dates are entered manually.';
    if (meta.publishedAt > todayISO()) return 'That publication date is in the future. Use “Schedule” to keep it local until you are ready.';
    return null;
  }

  async function ensureTagsRegistered(tags: string[]) {
    const known = new Set(data.tags.map((tag) => tag.name));
    const missing = tags.filter((tag) => !known.has(tag));
    if (!missing.length) return;
    await commitJson('content/tags.json', [...data.tags, ...missing.map((name) => ({ name }))], `Add tags: ${missing.join(', ')}`);
  }

  async function publish() {
    const validation = validateForPublish();
    if (validation) { setError(validation); return; }
    setBusy(true);
    setError('');
    try {
      const finalMeta: PostMeta = {
        ...meta,
        title: meta.title.trim(),
        slug: meta.slug.trim(),
        subtitle: meta.subtitle.trim(),
        excerpt: meta.excerpt.trim() || toExcerpt(body, 200),
        status: 'published',
        updatedAt: todayISO(),
      };

      await ensureTagsRegistered(finalMeta.tags);

      const previousSlug = originalSlug;
      const previousSha = fileSha;
      const path = `content/posts/${finalMeta.slug}.md`;
      const sha = previousSlug && previousSlug === finalMeta.slug ? previousSha || undefined : undefined;
      const nextSha = await commitText(path, serializePost(finalMeta, body), `${previousSlug ? 'Update' : 'Publish'} post: ${finalMeta.title}`, sha);

      fileShaRef.current = nextSha;
      setFileSha(nextSha);
      originalSlugRef.current = finalMeta.slug;
      setOriginalSlug(finalMeta.slug);
      metaRef.current = finalMeta;
      setMeta(finalMeta);
      dirtyRef.current = false;
      setDirty(false);
      (window as unknown as { __wxbDirty?: boolean }).__wxbDirty = false;

      if (previousSlug && previousSlug !== finalMeta.slug && previousSha) {
        try {
          await deleteFile(`content/posts/${previousSlug}.md`, previousSha, `Rename post: ${previousSlug} → ${finalMeta.slug}`);
        } catch (deleteError) {
          notify(`Published under the new slug, but the old file could not be removed: ${errorMessage(deleteError)}`, 'error');
        }
      }

      await deleteDraft(draftId.current).catch((draftError) => {
        notify(`Post published, but the local draft could not be cleared: ${errorMessage(draftError)}`, 'error');
      });
      bumpDrafts();
      const refreshed = await refresh(true);
      if (!refreshed) {
        notify('Post published, but repository content could not be reloaded. Refresh before opening another editor.', 'error');
        return;
      }
      notify('Post published. GitHub Actions will deploy it shortly.', 'success');
      navigate('#/posts');
    } catch (publishError) {
      setError(errorMessage(publishError));
      notify(errorMessage(publishError), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function schedule() {
    if (!meta.title.trim()) { setError('Give the essay a title before scheduling it.'); return; }
    if (!isValidSlug(meta.slug.trim())) { setError('The slug is not valid. Use letters, numbers, and hyphens.'); return; }
    if (!meta.publishedAt) { setError('Choose the intended publication date.'); return; }
    if (meta.publishedAt <= todayISO()) { setError('That date is not in the future. Use “Publish” for today or earlier dates.'); return; }
    const scheduled: PostMeta = { ...meta, status: 'scheduled' };
    setMeta(scheduled);
    metaRef.current = scheduled;
    await persistDraft(false);
    notify(
      'Scheduled locally. GitHub Pages cannot publish while this browser is closed: open this draft on the due date and press Publish. The content is never committed until then.',
      'info',
    );
  }

  async function unpublish() {
    if (!existing) return;
    setBusy(true);
    try {
      await addBackup({
        kind: 'post',
        title: existing.post.title,
        savedAt: new Date().toISOString(),
        content: serializePost(existing.post, existing.post.body),
      });
      const localMeta: PostMeta = { ...meta, status: 'draft' };
      const record: DraftRecord = {
        id: draftId.current,
        savedAt: new Date().toISOString(),
        meta: localMeta,
        body,
        originalSlug,
        originalPath: existing.path,
        baseSha: fileSha,
      };
      await putDraft(record);
      await deleteFile(existing.path, existing.sha, `Unpublish post: ${existing.post.title}`);
      await detach(existing.post.slug);
      setMeta(localMeta);
      setFileSha('');
      bumpDrafts();
      await refresh(true);
      setDirty(false);
      (window as unknown as { __wxbDirty?: boolean }).__wxbDirty = false;
      notify('Post removed from the public site. A local draft has been kept.', 'success');
      navigate('#/posts');
    } catch (unpublishError) {
      notify(errorMessage(unpublishError), 'error');
    } finally {
      setBusy(false);
      setConfirmUnpublish(false);
    }
  }

  async function detach(slug: string) {
    try {
      await detachPostReferences(slug, data, commitJson);
    } catch (cleanupError) {
      notify(
        `The essay is gone from the blog, but a listing still names it: ${errorMessage(cleanupError)} Open Front Page and Collections to clear it.`,
        'error',
      );
    }
  }

  async function remove() {
    setBusy(true);
    try {
      if (existing) {
        await addBackup({
          kind: 'post',
          title: existing.post.title,
          savedAt: new Date().toISOString(),
          content: serializePost(existing.post, existing.post.body),
        });
        await deleteFile(existing.path, existing.sha, `Delete post: ${existing.post.title}`);
        await detach(existing.post.slug);
      }
      await deleteDraft(draftId.current).catch(() => undefined);
      bumpDrafts();
      await refresh(true);
      setDirty(false);
      (window as unknown as { __wxbDirty?: boolean }).__wxbDirty = false;
      notify('Post deleted. A local backup was kept for published pieces.', 'success');
      navigate('#/posts');
    } catch (deleteError) {
      notify(errorMessage(deleteError), 'error');
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  function loadLocalDraft() {
    if (!localDraft) return;
    setMeta(localDraft.meta);
    setBody(localDraft.body);
    setOriginalSlug(localDraft.originalSlug);
    setFileSha(localDraft.baseSha);
    setSavedAt(localDraft.savedAt);
    setLocalDraft(null);
    setDirty(false);
  }

  async function discardLocalDraft() {
    if (!localDraft) return;
    await deleteDraft(localDraft.id).catch(() => undefined);
    setLocalDraft(null);
    bumpDrafts();
    notify('Local draft discarded. The published version will be edited.', 'success');
  }

  const tagSuggestions = useMemo(() => data.tags.map((tag) => tag.name), [data.tags]);
  const isPublished = Boolean(existing && existing.post.status === 'published');

  if (kind === 'draft' && !loaded) {
    return <div className="center-screen"><div className="spinner" /><p>Loading local draft…</p></div>;
  }

  if (loadError) {
    return (
      <div className="center-screen">
        <h2>Draft unavailable</h2>
        <p>{loadError}</p>
        <button className="btn btn-solid" type="button" onClick={() => navigate('#/posts')}>Back to posts</button>
      </div>
    );
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>{isPublished ? 'Edit published essay' : kind === 'draft' ? 'Edit local draft' : 'New essay'}</h2>
          <p>
            {isPublished
              ? 'Saving a draft does not change the public site. Publishing commits a new version.'
              : 'Drafts stay in this browser. Publishing commits the essay to GitHub.'}
          </p>
        </div>
        <div className="page-actions">
          <span className="save-state">{savedAt ? `Draft saved ${formatDateTime(savedAt)}` : dirty ? 'Unsaved changes' : 'No local draft yet'}</span>
          <button className="btn btn-ghost" type="button" onClick={() => setPreview(true)}>Preview</button>
          <button className="btn btn-ghost" type="button" onClick={() => void persistDraft(true)} disabled={busy}>Save draft</button>
          {!isPublished && (
            <button className="btn btn-ghost" type="button" onClick={() => void schedule()} disabled={busy}>Schedule</button>
          )}
          <button className="btn btn-solid" type="button" onClick={() => void publish()} disabled={busy}>
            {busy ? 'Working…' : isPublished ? 'Update published' : 'Publish'}
          </button>
        </div>
      </div>

      {error && <div className="notice-inline" style={{ borderLeftColor: '#c0392b' }}>{error}</div>}

      {localDraft && (
        <div className="notice-inline">
          <span>
            A local draft from {formatDateTime(localDraft.savedAt)} exists for this essay.
          </span>
          <span className="actions">
            <button className="btn btn-sm btn-solid" type="button" onClick={loadLocalDraft}>Load local draft</button>
            <button className="btn btn-sm btn-ghost" type="button" onClick={() => void discardLocalDraft()}>Discard</button>
          </span>
        </div>
      )}

      <div className="editor-layout">
        <div className="editor-main">
          <input
            className="editor-title-input"
            type="text"
            value={meta.title}
            placeholder="Essay title"
            aria-label="Title"
            onChange={(event) => changeTitle(event.target.value)}
          />
          <input
            className="editor-subtitle-input"
            type="text"
            value={meta.subtitle}
            placeholder="Optional subtitle"
            aria-label="Subtitle"
            onChange={(event) => { setMeta({ ...meta, subtitle: event.target.value }); markChanged(); }}
          />

          <DualEditor value={body} onChange={(value) => { setBody(value); markChanged(); }} />

          <div className="table-toolbar" style={{ marginTop: '0.8rem' }}>
            <span className="small muted">{body.trim() ? `${body.trim().split(/\s+/).length} words · ${body.length} characters` : 'Empty body'}</span>

            <button className="btn btn-sm btn-danger" type="button" onClick={() => setConfirmDelete(true)} disabled={busy}>Delete essay</button>
            {isPublished && (
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => setConfirmUnpublish(true)} disabled={busy}>Unpublish</button>
            )}
          </div>
        </div>

        <aside className="editor-side">
          <div className="meta-block">
            <h3>Publication</h3>
            <div className="field">
              <label htmlFor="p-lang">Language</label>
              <select id="p-lang" value={meta.language} onChange={(event) => changeLanguage(event.target.value as Lang)}>
                {LANGS.map((lang) => <option key={lang} value={lang}>{LANG_LABEL[lang]}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="p-slug">Slug</label>
              <input
                id="p-slug"
                type="text"
                value={meta.slug}
                onChange={(event) => { slugTouched.current = true; setMeta({ ...meta, slug: event.target.value }); markChanged(); }}
              />
              <span className="field-hint">URL: /blog/YYYY/MM/{meta.slug || 'slug'}/</span>
            </div>
            <div className="field">
              <label htmlFor="p-created">Created</label>
              <input id="p-created" type="date" value={meta.createdAt} onChange={(event) => { setMeta({ ...meta, createdAt: event.target.value }); markChanged(); }} />
              <span className="field-hint">Entered manually; independent of publication.</span>
            </div>
            <div className="field">
              <label htmlFor="p-published">Published</label>
              <input id="p-published" type="date" value={meta.publishedAt} onChange={(event) => { setMeta({ ...meta, publishedAt: event.target.value }); markChanged(); }} />
            </div>
            <div className="meta-list">
              <div className="row"><span>Updated</span><span>{meta.updatedAt ? formatDateTime(meta.updatedAt) : 'On publish'}</span></div>
              <div className="row"><span>Status</span><span>{meta.status}</span></div>
            </div>
            <div className="field" style={{ marginTop: '0.7rem' }}>
              <label htmlFor="p-visibility">Visibility</label>
              <select id="p-visibility" value={meta.visibility} onChange={(event) => { setMeta({ ...meta, visibility: event.target.value as PostMeta['visibility'] }); markChanged(); }}>
                <option value="public">Public</option>
                <option value="unlisted">Unlisted (direct link only)</option>
              </select>
            </div>
          </div>

          <div className="meta-block">
            <h3>Tags</h3>
            <div className="tag-editor">
              {meta.tags.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                  <button type="button" aria-label={`Remove ${tag}`} onClick={() => { setMeta({ ...meta, tags: meta.tags.filter((value) => value !== tag) }); markChanged(); }}>×</button>
                </span>
              ))}
              <input
                type="text"
                list="tag-options"
                placeholder="Add tag…"
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); addTag(); }
                  if (event.key === 'Backspace' && !tagInput && meta.tags.length) {
                    setMeta({ ...meta, tags: meta.tags.slice(0, -1) });
                    markChanged();
                  }
                }}
                onBlur={addTag}
              />
              <datalist id="tag-options">
                {tagSuggestions.map((tag) => <option key={tag} value={tag} />)}
              </datalist>
            </div>
          </div>

          <div className="meta-block">
            <h3>Collections</h3>
            <div className="checkbox-row" style={{ flexDirection: 'column', gap: '0.4rem' }}>
              {data.collections.length === 0 && <span className="small muted">No collections yet.</span>}
              {data.collections.map((collection) => (
                <label className="check" key={collection.id}>
                  <input
                    type="checkbox"
                    checked={meta.collections.includes(collection.id)}
                    onChange={(event) => {
                      const collections = event.target.checked
                        ? [...meta.collections, collection.id]
                        : meta.collections.filter((id) => id !== collection.id);
                      setMeta({ ...meta, collections });
                      markChanged();
                    }}
                  />
                  {collection.title}
                </label>
              ))}
            </div>
          </div>

          <div className="meta-block">
            <h3>Featured image</h3>
            <div className="featured-image">
              {meta.featuredImage
                ? <img src={rawUrlFor(meta.featuredImage)} alt="Featured" />
                : <div className="editor-empty">Using the default cover</div>}
              <div className="actions">
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setPicker(true)}>Choose</button>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => { setMeta({ ...meta, featuredImage: '' }); markChanged(); }}>Clear</button>
              </div>
            </div>
          </div>

          <div className="meta-block">
            <h3>Excerpt</h3>
            <div className="field">
              <textarea
                rows={4}
                value={meta.excerpt}
                placeholder="A short description for lists and search."
                onChange={(event) => { setMeta({ ...meta, excerpt: event.target.value }); markChanged(); }}
              />
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => { setMeta({ ...meta, excerpt: toExcerpt(body, 200) }); markChanged(); }}>
                Generate from text
              </button>
            </div>
          </div>
        </aside>
      </div>

      {picker && (
        <MediaPicker
          media={data.media}
          selectLabel="Use as featured image"
          onSelect={(url) => { setMeta({ ...meta, featuredImage: url }); markChanged(); setPicker(false); }}
          onUploaded={() => { void refresh(true); }}
          onClose={() => setPicker(false)}
        />
      )}

      {preview && <PreviewModal post={{ meta, body }} onClose={() => setPreview(false)} />}

      {confirmUnpublish && existing && (
        <ConfirmModal
          title="Unpublish essay"
          danger
          busy={busy}
          confirmLabel="Unpublish"
          message={(
            <>
              <p>Remove <strong>“{existing.post.title}”</strong> from the public site?</p>
              <p className="small muted">
                The published file is deleted from the repository and its URL will stop working. A local draft
                is kept so you can republish later.
              </p>
            </>
          )}
          onConfirm={() => void unpublish()}
          onClose={() => setConfirmUnpublish(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          title="Delete essay"
          danger
          busy={busy}
          confirmLabel="Delete permanently"
          message={(
            <>
              <p>Delete <strong>“{meta.title || 'Untitled'}”</strong>?</p>
              <p className="small muted">
                {existing
                  ? 'The published file will be deleted, and a copy kept in local backups and Git history.'
                  : 'The local draft will be removed. Nothing has been published.'}
              </p>
            </>
          )}
          onConfirm={() => void remove()}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
