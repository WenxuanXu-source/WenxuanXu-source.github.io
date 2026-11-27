import { dump, load } from 'js-yaml';
import type { Lang, Post, PostMeta, PostStatus, Visibility } from '../lib/types';
import { isLang } from '../lib/types';
import { toExcerpt } from '../lib/markdown';

export interface PostFile {
  post: Post;
  path: string;
  sha: string;
}

function asString(value: unknown, fallback = ''): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return fallback;
}

function dateOnly(value: unknown): string {
  const text = asString(value);
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : text;
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

function statusOf(value: unknown): PostStatus {
  return value === 'published' || value === 'scheduled' || value === 'draft' ? value : 'draft';
}

function visibilityOf(value: unknown): Visibility {
  return value === 'unlisted' ? 'unlisted' : 'public';
}

export function parsePostFile(text: string, path: string, sha: string): PostFile {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  const data = (match ? load(match[1]) : {}) as Record<string, unknown> | null;
  const body = (match ? match[2] : text).trim();
  const fileSlug = path.split('/').pop()?.replace(/\.md$/, '') || '';
  const slug = asString(data?.slug) || fileSlug;
  const language = isLang(data?.language) ? data.language : 'en';
  const title = asString(data?.title, 'Untitled');
  const excerpt = asString(data?.excerpt);
  const post: Post = {
    title,
    subtitle: asString(data?.subtitle),
    slug,
    language,
    excerpt: excerpt || toExcerpt(body),
    createdAt: dateOnly(data?.createdAt),
    publishedAt: dateOnly(data?.publishedAt),
    updatedAt: asString(data?.updatedAt),
    status: statusOf(data?.status),
    tags: list(data?.tags),
    collections: list(data?.collections),
    featuredImage: asString(data?.featuredImage),
    visibility: visibilityOf(data?.visibility),
    body,
  };
  return { post, path, sha };
}

export function serializePost(meta: PostMeta, body: string): string {
  const data = {
    title: meta.title,
    subtitle: meta.subtitle,
    slug: meta.slug,
    language: meta.language,
    excerpt: meta.excerpt,
    createdAt: meta.createdAt,
    publishedAt: meta.publishedAt,
    updatedAt: meta.updatedAt,
    status: meta.status,
    tags: meta.tags,
    collections: meta.collections,
    featuredImage: meta.featuredImage,
    visibility: meta.visibility,
  };
  const yaml = dump(data, { lineWidth: -1, noRefs: true });
  return `---\n${yaml}---\n\n${body.trim()}\n`;
}

export function emptyMeta(lang: Lang): PostMeta {
  return {
    title: '',
    subtitle: '',
    slug: '',
    language: lang,
    excerpt: '',
    createdAt: '',
    publishedAt: '',
    updatedAt: '',
    status: 'draft',
    tags: [],
    collections: [],
    featuredImage: '',
    visibility: 'public',
  };
}

export function isValidSlug(slug: string): boolean {
  return /^[\p{Letter}\p{Number}]+(?:-[\p{Letter}\p{Number}]+)*$/u.test(slug);
}

export function sortPosts(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.title.localeCompare(b.title));
}

export function formDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '';
}
