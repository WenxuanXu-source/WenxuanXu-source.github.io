import type { Lang, PostMeta } from './types';
import { LANG_LOCALE } from './types';
import { t } from './i18n';

export const SITE = 'https://www.wenxuanxu.uk';

export function langPath(lang: Lang, path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (lang === 'en') return clean;
  if (clean === '/') return `/${lang}/`;
  return `/${lang}${clean}`;
}

export function sectionUrl(lang: Lang, section: '' | 'cv' | 'statement' | 'resources'): string {
  const path = section === '' ? '/' : `/${section}/`;
  return langPath(lang, path);
}

export function recentResearchPath(lang: Lang): string {
  return langPath(lang, '/statement/recent/');
}

export function postDateParts(meta: Pick<PostMeta, 'publishedAt'>): { year: string; month: string } {
  const date = new Date(meta.publishedAt);
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return { year, month };
}

export function postUrl(meta: Pick<PostMeta, 'publishedAt' | 'slug'>): string {
  const { year, month } = postDateParts(meta);
  return `/blog/${year}/${month}/${meta.slug}/`;
}

export function archiveUrl(year?: string, month?: string): string {
  if (!year) return '/blog/archive/';
  return `/blog/archive/#${year}${month ? `-${month}` : ''}`;
}

export function tagUrl(slug: string): string {
  return `/blog/tag/${slug}/`;
}

export function collectionUrl(id: string): string {
  return `/blog/collection/${id}/`;
}

export function blogIndexPath(lang: Lang): string {
  return langPath(lang, '/blog/');
}

export function blogArchivePath(lang: Lang): string {
  return langPath(lang, '/blog/archive/');
}

export function blogTimelinePath(lang: Lang): string {
  return langPath(lang, '/blog/timeline/');
}

export function blogNetworkPath(lang: Lang): string {
  return langPath(lang, '/blog/network/');
}

function toDate(value: string): Date {
  if (!value) return new Date(Number.NaN);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
}

export function formatDate(value: string, lang: Lang, opts: Intl.DateTimeFormatOptions = {}): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(LANG_LOCALE[lang], {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
    ...opts,
  }).format(date);
}

export function formatMonth(value: string, lang: Lang): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(LANG_LOCALE[lang], { month: 'long', timeZone: 'UTC' }).format(date);
}

export function formatDateTime(value: string, lang: Lang = 'en'): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(value.length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}),
  };
  return new Intl.DateTimeFormat(LANG_LOCALE[lang], options).format(date);
}

export function todayISO(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export function isPublishedAt(value: string, now = new Date()): boolean {
  if (!value) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    return value <= today;
  }
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() <= now.getTime();
}

export function slugify(input: string): string {
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/['"“”‘’·]/g, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function readingMinutes(body: string): number {
  const cjk = (body.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length;
  const words = body
    .replace(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g, ' ')
    .replace(/[`*_>#\-\[\]\(\)!]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(cjk / 400 + words / 220));
}

/** A long manuscript reads in hours, not minutes; nobody counts past 999. */
export function readingLabel(minutes: number, lang: Lang): string {
  if (minutes >= 120) return `${Math.round(minutes / 60)} ${t(lang, 'blog.hoursRead')}`;
  return `${minutes} ${t(lang, 'blog.minRead')}`;
}

export function absoluteUrl(path: string): string {
  return new URL(path, SITE).toString();
}
