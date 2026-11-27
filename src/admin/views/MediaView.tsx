import { useMemo, useRef, useState } from 'react';
import { useAdmin } from '../context';
import { ConfirmModal } from '../ui';
import { deleteFile, errorMessage } from '../github';
import { copyText, formatBytes, uploadMedia, rawUrlFor, type MediaFile } from '../media';

export default function MediaView() {
  const { data, refresh, notify } = useAdmin();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'image' | 'pdf'>('all');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [deleting, setDeleting] = useState<MediaFile | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const files = useMemo(() => {
    const term = query.trim().toLowerCase();
    return data.media
      .filter((file) => (kind === 'all' ? true : file.kind === kind))
      .filter((file) => !term || file.name.toLowerCase().includes(term) || file.url.toLowerCase().includes(term))
      .sort((a, b) => a.path.localeCompare(b.path))
      .reverse();
  }, [data.media, query, kind]);

  async function upload(filesToUpload: File[]) {
    if (!filesToUpload.length) return;
    setBusy(true);
    let success = 0;
    const failures: string[] = [];
    for (let index = 0; index < filesToUpload.length; index += 1) {
      const file = filesToUpload[index];
      setProgress(`Uploading ${index + 1} of ${filesToUpload.length}: ${file.name}`);
      try {
        await uploadMedia(file);
        success += 1;
      } catch (error) {
        failures.push(`${file.name}: ${errorMessage(error)}`);
      }
    }
    setBusy(false);
    setProgress('');
    if (inputRef.current) inputRef.current.value = '';
    if (success) {
      await refresh(true);
      notify(`${success} file${success === 1 ? '' : 's'} uploaded.`, 'success');
    }
    if (failures.length) notify(failures.join(' '), 'error');
  }

  async function remove(file: MediaFile) {
    setBusy(true);
    try {
      await deleteFile(file.path, file.sha, `Delete media: ${file.name}`);
      await refresh(true);
      setDeleting(null);
      notify('File deleted.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await copyText(url);
      notify('URL copied to the clipboard.', 'success');
    } catch {
      notify('Could not copy to the clipboard.', 'error');
    }
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h2>Media Library</h2>
          <p>Images and PDFs live in <span className="mono">public/uploads/</span>. Images are resized and recompressed in the browser where useful.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-solid" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? 'Working…' : 'Upload files'}
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml,application/pdf"
        style={{ display: 'none' }}
        onChange={(event) => void upload(Array.from(event.target.files || []))}
      />

      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click(); }}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void upload(Array.from(event.dataTransfer.files));
        }}
      >
        <strong>Drop files here, or click to choose</strong>
        <span>JPG · PNG · WebP · GIF · SVG · PDF — images up to 12 MB, PDFs up to 25 MB</span>
        {progress && <span>{progress}</span>}
      </div>

      <div className="table-toolbar">
        <input type="search" placeholder="Search filenames…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="group" style={{ display: 'flex', gap: '0.3rem' }}>
          {(['all', 'image', 'pdf'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`chip${kind === value ? ' is-active' : ''}`}
              onClick={() => setKind(value)}
            >
              {value === 'all' ? 'All' : value === 'image' ? 'Images' : 'PDFs'}
            </button>
          ))}
        </div>
        <span className="small muted">{files.length} of {data.media.length} files</span>
      </div>

      {files.length === 0 ? (
        <p className="empty-panel">No media files match this filter.</p>
      ) : (
        <div className="media-grid">
          {files.map((file) => (
            <div className="media-card" key={file.path}>
              <div className="preview">
                {file.kind === 'image'
                  ? <img src={rawUrlFor(file.url)} alt={file.name} loading="lazy" />
                  : <span className="pdf-mark">{file.kind === 'pdf' ? 'PDF' : file.ext.toUpperCase()}</span>}
              </div>
              <div className="info">
                <div className="name" title={file.name}>{file.name}</div>
                <div className="meta-line">
                  <span>{file.ext.toUpperCase()}</span>
                  <span>{formatBytes(file.size)}</span>
                </div>
              </div>
              <div className="actions">
                <button type="button" onClick={() => void copy(file.url)}>Copy URL</button>
                <a href={file.url} target="_blank" rel="noopener noreferrer">Open</a>
                <button type="button" onClick={() => setDeleting(file)} disabled={busy}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {deleting && (
        <ConfirmModal
          title="Delete media file"
          danger
          busy={busy}
          confirmLabel="Delete file"
          message={(
            <>
              <p>Delete <strong>{deleting.name}</strong> from the repository?</p>
              <p className="small muted">
                Any essay or page still pointing to <span className="mono">{deleting.url}</span> will show a
                broken image or link. Git history retains the file.
              </p>
            </>
          )}
          onConfirm={() => void remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
