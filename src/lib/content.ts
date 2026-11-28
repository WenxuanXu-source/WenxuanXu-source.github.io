import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type {
  CollectionRecord,
  CVContent,
  HomeContent,
  Lang,
  Post,
  ResourcesContent,
  SiteSettings,
  StatementContent,
  TagRecord,
} from './types';
import { LANGS, isLang } from './types';
import { isPublishedAt, slugify } from './url';
import { toExcerpt } from './markdown';

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');

function readJSON<T>(file: string): T {
  const full = path.join(CONTENT, file);
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
  } catch (error) {
    throw new Error(`Failed to read content/${file}: ${(error as Error).message}`);
  }
}

function asString(value: unknown, fallback = ''): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

function asLang(value: unknown): Lang {
  if (!isLang(value)) throw new Error(`Invalid post language: ${String(value)}`);
  return value;
}

export function getSettings(): SiteSettings {
  return readJSON<SiteSettings>('site.json');
}

export function getHome(lang: Lang): HomeContent {
  return readJSON<HomeContent>(`home/${lang}.json`);
}

export function getCV(lang: Lang): CVContent {
  return readJSON<CVContent>(`cv/${lang}.json`);
}

export function getStatement(lang: Lang): StatementContent {
  return readJSON<StatementContent>(`statement/${lang}.json`);
}

export function getRecentResearch(lang: Lang): StatementContent {
  return readJSON<StatementContent>(`recent-research/${lang}.json`);
}

export function getResources(lang: Lang): ResourcesContent {
  return readJSON<ResourcesContent>(`resources/${lang}.json`);
}

export function getTags(): TagRecord[] {
  return readJSON<TagRecord[]>('tags.json');
}

export function getCollections(): CollectionRecord[] {
  return readJSON<CollectionRecord[]>('collections.json');
}

export function getAllPosts(): Post[] {
  const dir = path.join(CONTENT, 'posts');
  const posts: Post[] = [];
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.md'))) {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const parsed = matter(raw);
      const data = parsed.data as Record<string, unknown>;
      const slug = asString(data.slug) || file.replace(/\.md$/, '');
      const status = asString(data.status, 'draft');
      if (status !== 'draft' && status !== 'published' && status !== 'scheduled') {
        throw new Error(`Post ${file} has an invalid status: ${status}`);
      }
      const visibility = asString(data.visibility, 'public');
      const post: Post = {
        title: asString(data.title, 'Untitled'),
        subtitle: asString(data.subtitle),
        slug,
        language: asLang(data.language),
        excerpt: asString(data.excerpt),
        createdAt: asString(data.createdAt),
        publishedAt: asString(data.publishedAt),
        updatedAt: asString(data.updatedAt),
        status,
        tags: asStringArray(data.tags),
        collections: asStringArray(data.collections),
        featuredImage: asString(data.featuredImage),
        visibility: visibility === 'unlisted' ? 'unlisted' : 'public',
        body: parsed.content.trim(),
      };
      if (!post.excerpt) post.excerpt = toExcerpt(post.body);
      posts.push(post);
    }
  }
  posts.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.title.localeCompare(b.title));
  return posts;
}

export function getPublishedPosts(now = new Date()): Post[] {
  return getAllPosts().filter(
    (post) => post.status === 'published' && post.slug && isPublishedAt(post.publishedAt, now),
  );
}

export function getPublicPosts(now = new Date()): Post[] {
  return getPublishedPosts(now).filter((post) => post.visibility === 'public');
}

export function getPostBySlug(slug: string): Post | undefined {
  return getPublishedPosts().find((post) => post.slug === slug);
}

export interface TagSummary {
  name: string;
  slug: string;
  count: number;
}

export function getTagSummaries(posts = getPublicPosts()): TagSummary[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, slug: slugify(name), count }))
    .filter((tag) => tag.slug && tag.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export interface CollectionSummary extends CollectionRecord {
  posts: Post[];
}

export function getCollectionSummaries(posts = getPublicPosts()): CollectionSummary[] {
  return getCollections().map((collection) => {
    const members = posts.filter((post) => post.collections.includes(collection.id));
    const ordered = [...members].sort((a, b) => {
      const ai = collection.order?.indexOf(a.slug) ?? -1;
      const bi = collection.order?.indexOf(b.slug) ?? -1;
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
    return { ...collection, posts: ordered };
  });
}

export interface ArchiveMonth {
  month: string;
  posts: Post[];
}

export interface ArchiveYear {
  year: string;
  months: ArchiveMonth[];
  count: number;
}

export function getArchives(posts = getPublicPosts()): ArchiveYear[] {
  const years = new Map<string, Map<string, Post[]>>();
  for (const post of posts) {
    const date = new Date(post.publishedAt);
    if (Number.isNaN(date.getTime())) continue;
    const year = String(date.getUTCFullYear());
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    if (!years.has(year)) years.set(year, new Map());
    const months = years.get(year)!;
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(post);
  }
  return [...years.entries()]
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([year, months]) => {
      const monthList = [...months.entries()]
        .sort((a, b) => Number(b[0]) - Number(a[0]))
        .map(([month, monthPosts]) => ({
          month,
          posts: monthPosts.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
        }));
      return { year, months: monthList, count: monthList.reduce((sum, item) => sum + item.posts.length, 0) };
    });
}

export function getRelatedPosts(post: Post, limit = 3): Post[] {
  const posts = getPublicPosts().filter((candidate) => candidate.slug !== post.slug);
  const scored = posts
    .map((candidate) => {
      const sharedTags = candidate.tags.filter((tag) => post.tags.includes(tag)).length;
      const sharedCollections = candidate.collections.filter((id) => post.collections.includes(id)).length;
      const score = sharedTags * 3 + sharedCollections * 2;
      return { candidate, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.candidate.publishedAt) - Date.parse(a.candidate.publishedAt));
  return scored.slice(0, limit).map((item) => item.candidate);
}

export function getAdjacentPosts(post: Post): { newer?: Post; older?: Post } {
  const posts = getPublishedPosts();
  const index = posts.findIndex((item) => item.slug === post.slug);
  if (index === -1) return {};
  return { newer: posts[index - 1], older: posts[index + 1] };
}

export function getFeaturedHome(lang: Lang): {
  home: HomeContent;
  posts: Post[];
  collections: CollectionSummary[];
  resources: ResourcesContent['items'];
} {
  const home = getHome(lang);
  const publicPosts = getPublicPosts();
  const allCollections = getCollectionSummaries(publicPosts);
  const resources = getResources(lang);
  return {
    home,
    posts: home.featuredPosts
      .map((slug) => publicPosts.find((post) => post.slug === slug))
      .filter((post): post is Post => Boolean(post)),
    collections: home.featuredCollections
      .map((id) => allCollections.find((collection) => collection.id === id))
      .filter((collection): collection is CollectionSummary => Boolean(collection)),
    resources: home.featuredResources
      .map((id) => resources.items.find((item) => item.id === id))
      .filter((item): item is ResourcesContent['items'][number] => Boolean(item)),
  };
}

export function allLangs(): Lang[] {
  return LANGS;
}

export function findTag(slug: string): TagSummary | undefined {
  return getTagSummaries().find((tag) => tag.slug === slug);
}

export function findCollection(id: string): CollectionSummary | undefined {
  return getCollectionSummaries().find((collection) => collection.id === id);
}
