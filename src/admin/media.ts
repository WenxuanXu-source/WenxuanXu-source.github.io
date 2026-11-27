import { OWNER, REPO, putFile } from './github';
import { slugify } from '../lib/url';

export interface MediaFile {
  path: string;
  url: string;
  name: string;
  ext: string;
  kind: 'image' | 'pdf' | 'other';
  size: number;
  sha: string;
}

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg']);
const MAX_IMAGE = 12 * 1024 * 1024;
const MAX_PDF = 25 * 1024 * 1024;

export function extOf(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

export function mediaKind(ext: string): MediaFile['kind'] {
  if (IMAGE_EXT.has(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  return 'other';
}

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '0 B';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} kB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function rawUrlFor(url: string): string {
  if (url.startsWith('/uploads/')) {
    return `https://raw.githubusercontent.com/${OWNER}/${REPO}/main/public${url}`;
  }
  return url;
}

export function mediaFromPath(path: string, size: number, sha: string): MediaFile {
  const name = path.split('/').pop() || path;
  const ext = extOf(name);
  return {
    path,
    url: path.replace(/^public/, ''),
    name,
    ext,
    kind: mediaKind(ext),
    size,
    sha,
  };
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buffer.length; i += chunk) {
    binary += String.fromCharCode(...buffer.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function sanitizeSvg(text: string): string {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('The SVG file could not be parsed.');
  doc.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((node) => node.remove());
  doc.querySelectorAll('*').forEach((element) => {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (name.startsWith('on')) element.removeAttribute(attribute.name);
      else if ((name === 'href' || name === 'xlink:href') && (value.startsWith('javascript:') || value.startsWith('data:text/html'))) {
        element.removeAttribute(attribute.name);
      }
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}

async function optimizeImage(file: File): Promise<{ blob: Blob; ext: string }> {
  const ext = extOf(file.name);
  if (ext === 'svg') {
    if (file.size > 2 * 1024 * 1024) throw new Error('SVG files must be smaller than 2 MB.');
    const text = sanitizeSvg(await file.text());
    return { blob: new Blob([text], { type: 'image/svg+xml' }), ext: 'svg' };
  }
  if (ext === 'gif') return { blob: file, ext: 'gif' };

  const bitmap = await createImageBitmap(file);
  const max = 2400;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const needsResize = scale < 1;
  const needsWeight = file.size > 1.4 * 1024 * 1024 || ext === 'png';
  if (!needsResize && !needsWeight) {
    bitmap.close();
    return { blob: file, ext };
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return { blob: file, ext };
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
  if (webp && webp.size < file.size) return { blob: webp, ext: 'webp' };

  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (jpeg && jpeg.size < file.size && ext !== 'png') return { blob: jpeg, ext: 'jpg' };
  return { blob: file, ext };
}

export async function uploadMedia(file: File): Promise<MediaFile> {
  const ext = extOf(file.name);
  const kind = mediaKind(ext);
  if (kind === 'other') throw new Error('Only images (JPG, PNG, WebP, GIF, SVG) and PDF files can be uploaded.');
  if (kind === 'image' && file.size > MAX_IMAGE) throw new Error('Images must be smaller than 12 MB.');
  if (kind === 'pdf' && file.size > MAX_PDF) throw new Error('PDF files must be smaller than 25 MB.');

  const optimized = kind === 'image' ? await optimizeImage(file) : { blob: file, ext };
  const now = new Date();
  const folder = `public/uploads/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const base = slugify(file.name.replace(/\.[^.]+$/, '')) || 'file';
  const name = `${Date.now()}-${base}.${optimized.ext}`;
  const path = `${folder}/${name}`;
  const content = await blobToBase64(optimized.blob);
  const result = await putFile(path, content, `Upload media: ${name}`, undefined, true);
  return {
    path,
    url: path.replace(/^public/, ''),
    name,
    ext: optimized.ext,
    kind,
    size: optimized.blob.size,
    sha: result.sha,
  };
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}
