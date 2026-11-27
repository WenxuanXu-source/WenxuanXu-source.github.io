import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { renderMarkdown } from '../lib/markdown';
import { LANG_LABEL, LANGS, type Lang, type PostMeta } from '../lib/types';
import { formatDate } from '../lib/url';
import type { MediaFile } from './media';
import { uploadMedia, formatBytes, rawUrlFor } from './media';
import { errorMessage } from './github';

export interface ToastItem {
  id: number;
  kind: 'info' | 'success' | 'error';
  message: string;
}

export function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.kind}`}>
          <button type="button" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">×</button>
          {toast.message}
        </div>
      ))}
    </div>
  );
}

export function Modal({
  title,
  children,
  footer,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const titleId = useMemo(() => `modal-${Math.random().toString(36).slice(2)}`, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={busy ? () => undefined : onClose}
      footer={(
        <>
          <button className="btn btn-ghost" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-solid'}`} type="button" onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      )}
    >
      {message}
    </Modal>
  );
}

export function PreviewModal({ post, onClose }: { post: { meta: PostMeta; body: string }; onClose: () => void }) {
  const { meta, body } = post;
  const rendered = useMemo(() => renderMarkdown(body), [body]);
  return (
    <Modal title="Preview" wide onClose={onClose}>
      <div className="preview-frame">
        <p className="preview-meta">
          <span>{formatDate(meta.publishedAt || meta.createdAt || new Date().toISOString(), meta.language)}</span>
          <span>·</span>
          <span>{LANG_LABEL[meta.language]}</span>
          <span>·</span>
          <span>{meta.status}</span>
        </p>
        <h1 className="article-title" style={{ fontSize: 'clamp(1.9rem, 4vw, 2.7rem)' }}>{meta.title || 'Untitled'}</h1>
        {meta.subtitle && <p className="article-subtitle">{meta.subtitle}</p>}
        <div className="divider" />
        <div className="prose" dangerouslySetInnerHTML={{ __html: rendered.html }} />
      </div>
    </Modal>
  );
}

export function LangTabs({ value, onChange }: { value: Lang; onChange: (lang: Lang) => void }) {
  return (
    <div className="lang-tabs" role="tablist" aria-label="Language version">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          role="tab"
          aria-selected={value === lang}
          className={value === lang ? 'active' : ''}
          onClick={() => onChange(lang)}
        >
          {LANG_LABEL[lang]}
        </button>
      ))}
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" aria-label="Loading" />;
}

export function MediaPicker({
  media,
  onSelect,
  onClose,
  onUploaded,
  selectLabel = 'Use file',
}: {
  media: MediaFile[];
  onSelect: (url: string) => void;
  onClose: () => void;
  onUploaded: (file: MediaFile) => void;
  selectLabel?: string;
}) {
  const [files, setFiles] = useState(media);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = files.filter((file) => file.name.toLowerCase().includes(query.toLowerCase()));
  const visible = filtered.slice().reverse();

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const uploaded = await uploadMedia(file);
      setFiles((current) => [...current, uploaded]);
      onUploaded(uploaded);
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <Modal title="Media Library" wide onClose={busy ? () => undefined : onClose}>
      <div className="table-toolbar">
        <label className="check">
          <button className="btn btn-sm" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? 'Uploading…' : 'Upload file'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml,application/pdf"
            style={{ display: 'none' }}
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </label>
        <input
          type="search"
          placeholder="Filter files…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="small muted">{files.length} files</span>
      </div>
      {error && <p className="field-hint" style={{ color: '#e07a6b' }}>{error}</p>}
      {visible.length === 0 ? (
        <p className="empty-panel">No files yet. Upload an image or PDF to begin.</p>
      ) : (
        <div className="media-grid">
          {visible.map((file) => (
            <div
              key={file.path}
              className="media-card selectable"
              role="button"
              tabIndex={0}
              onClick={() => onSelect(file.url)}
              onKeyDown={(event) => { if (event.key === 'Enter') onSelect(file.url); }}
              title={selectLabel}
            >
              <div className="preview">
                {file.kind === 'image'
                  ? <img src={rawUrlFor(file.url)} alt="" loading="lazy" />
                  : <span className="pdf-mark">{file.kind === 'pdf' ? 'PDF' : file.ext.toUpperCase()}</span>}
              </div>
              <div className="info">
                <div className="name">{file.name}</div>
                <div className="meta-line"><span>{file.ext.toUpperCase()}</span><span>{formatBytes(file.size)}</span></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="field-hint" style={{ color: '#e07a6b' }}>{children}</p>;
}
