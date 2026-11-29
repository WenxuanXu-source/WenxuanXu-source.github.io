import { getSiteFile, putSiteFile, verifySiteAccess } from './github';
import { ARCHIVE_SITE } from './sites';

export const ARCHIVE_CATALOGUE_PATH = 'content/archive.json';

export interface ArchiveCollection {
  id: string;
  title: string;
}

export interface ArchiveResource {
  id: string;
  title: string;
  creator: string;
  description: string;
  collection: string;
  format: string;
  size: string;
  updated: string;
  file: string;
  source: string;
}

export interface ArchiveCatalogue {
  collections: ArchiveCollection[];
  resources: ArchiveResource[];
}

export interface ArchiveSnapshot {
  catalogue: ArchiveCatalogue;
  sha: string;
  canPush: boolean;
}

export interface ParsedArchiveLink {
  identifier: string;
  fileName: string;
  kind: 'details' | 'download' | 'metadata';
}

export function parseArchiveLink(value: string): ParsedArchiveLink {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || (url.hostname !== 'archive.org' && url.hostname !== 'www.archive.org')) {
    throw new Error('Use an HTTPS archive.org details, download, or metadata link.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (!['details', 'download', 'metadata'].includes(parts[0]) || !parts[1]) {
    throw new Error('The URL must contain an Internet Archive item identifier.');
  }
  let fileName = '';
  if (parts[0] === 'download') {
    try {
      fileName = decodeURIComponent(parts.slice(2).join('/'));
    } catch {
      fileName = parts.slice(2).join('/');
    }
  }
  return { identifier: parts[1], fileName, kind: parts[0] as ParsedArchiveLink['kind'] };
}

export function isArchiveSource(value: string): boolean {
  try {
    parseArchiveLink(value);
    return true;
  } catch {
    return false;
  }
}

export function isArchiveDownload(value: string): boolean {
  try {
    const parsed = parseArchiveLink(value);
    return parsed.kind === 'download' && Boolean(parsed.fileName);
  } catch {
    return false;
  }
}

export function archiveSourceUrl(identifier: string): string {
  return `https://archive.org/details/${encodeURIComponent(identifier)}`;
}

export function archiveDownloadUrl(identifier: string, fileName: string): string {
  const encodedPath = fileName.split('/').map(encodeURIComponent).join('/');
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
}

export function formatArchiveBytes(value: unknown): string {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function parseCatalogue(text: string): ArchiveCatalogue {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`${ARCHIVE_CATALOGUE_PATH} is not valid JSON.`);
  }
  const root = objectValue(raw, 'Archive catalogue');
  if (!Array.isArray(root.collections) || !Array.isArray(root.resources)) {
    throw new Error('Archive catalogue must contain collections and resources arrays.');
  }
  const collections = root.collections.map((entry, index) => {
    const value = objectValue(entry, `Collection ${index + 1}`);
    const id = stringValue(value.id).trim();
    const title = stringValue(value.title).trim();
    if (!id || !title) throw new Error(`Collection ${index + 1} needs an id and title.`);
    return { id, title };
  });
  const resources = root.resources.map((entry, index) => {
    const value = objectValue(entry, `Resource ${index + 1}`);
    const resource: ArchiveResource = {
      id: stringValue(value.id).trim(),
      title: stringValue(value.title).trim(),
      creator: stringValue(value.creator),
      description: stringValue(value.description),
      collection: stringValue(value.collection),
      format: stringValue(value.format),
      size: stringValue(value.size),
      updated: stringValue(value.updated),
      file: stringValue(value.file),
      source: stringValue(value.source),
    };
    validateArchiveResource(resource, collections);
    return resource;
  });
  if (new Set(collections.map((item) => item.id)).size !== collections.length) {
    throw new Error('Archive collection identifiers must be unique.');
  }
  if (new Set(resources.map((item) => item.id)).size !== resources.length) {
    throw new Error('Archive resource identifiers must be unique.');
  }
  return { collections, resources };
}

export function validateArchiveResource(resource: ArchiveResource, collections: ArchiveCollection[]): void {
  if (!resource.id.trim() || !resource.title.trim()) throw new Error('An Archive resource needs an identifier and title.');
  if (!collections.some((collection) => collection.id === resource.collection)) {
    throw new Error(`“${resource.title}” points to a missing folder.`);
  }
  if (!isArchiveSource(resource.source)) {
    throw new Error(`“${resource.title}” needs a valid Internet Archive source URL.`);
  }
  if (!isArchiveDownload(resource.file)) {
    throw new Error(`“${resource.title}” needs a valid Internet Archive file download URL.`);
  }
}

export async function loadArchiveCatalogue(): Promise<ArchiveSnapshot> {
  const repo = await verifySiteAccess(ARCHIVE_SITE);
  const file = await getSiteFile(ARCHIVE_SITE, ARCHIVE_CATALOGUE_PATH);
  return {
    catalogue: parseCatalogue(file.text),
    sha: file.sha,
    canPush: Boolean(repo.permissions?.push),
  };
}

export async function saveArchiveCatalogue(catalogue: ArchiveCatalogue, sha: string): Promise<string> {
  const validated = parseCatalogue(JSON.stringify(catalogue));
  const result = await putSiteFile(
    ARCHIVE_SITE,
    ARCHIVE_CATALOGUE_PATH,
    `${JSON.stringify(validated, null, 2)}\n`,
    'Update Internet Archive catalogue',
    sha,
  );
  return result.sha;
}
