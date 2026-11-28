import { t } from './i18n';
import type { Lang, Post, SiteSettings } from './types';
import { absoluteUrl, postUrl } from './url';

export type CitationId = 'chicago' | 'mla' | 'gbt' | 'bibtex';

export interface Citation {
  id: CitationId;
  label: string;
  text: string;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// MLA abbreviates every month except May, June and July.
const MLA_MONTHS = [
  'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June',
  'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.',
];

const LANGID: Record<Lang, string> = { en: 'english', zh: 'chinese', ja: 'japanese' };

const STOPWORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'nor',
  'of', 'on', 'or', 'the', 'to', 'with',
]);

const NO_DATE = { year: '', month: '', day: '' };

type CiteKeySource = Pick<Post, 'title' | 'slug' | 'publishedAt' | 'language'>;
type Parts = Array<string | false | undefined>;

function dateParts(value: string): { year: string; month: string; day: string } {
  if (!value) return NO_DATE;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  if (Number.isNaN(date.getTime())) return NO_DATE;
  // UTC, so the cited date always matches the date encoded in postUrl().
  return {
    year: String(date.getUTCFullYear()),
    month: String(date.getUTCMonth() + 1).padStart(2, '0'),
    day: String(date.getUTCDate()).padStart(2, '0'),
  };
}

function monthName(list: string[], month: string): string {
  const index = Number(month) - 1;
  return index >= 0 && index < 12 ? list[index] : '';
}

// The author is cited under the name the essay itself is published with.
function authorOf(post: Pick<Post, 'language'>, settings: SiteSettings): string {
  return (settings.displayNames?.[post.language] ?? settings.displayName ?? '').trim();
}

function siteOf(post: Pick<Post, 'language'>, settings: SiteSettings): string {
  return (settings.titles?.[post.language] ?? settings.title ?? '').trim();
}

// Chicago and MLA invert a name with separate family and given parts; an
// unspaced Chinese or Japanese name is left in the order its author writes it.
function invert(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;
  return `${parts[parts.length - 1]}, ${parts.slice(0, -1).join(' ')}`;
}

function familyPart(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? '';
}

function sentence(parts: Parts): string {
  return parts.filter((part): part is string => Boolean(part)).join(' ').replace(/\s{2,}/g, ' ').trim();
}

function tex(value: string): string {
  return value.replace(/[\\&#%_]/g, (char) => `\\${char}`);
}

function fold(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function titleWord(title: string): string {
  for (const raw of title.split(/\s+/)) {
    const token = fold(raw);
    if (!token || /^\d+$/.test(token) || STOPWORDS.has(token)) continue;
    return token;
  }
  return '';
}

/** FNV-1a, only to keep a non-Latin citekey unique and stable. */
function hash31(value: string): number {
  let hash = 2166136261 >>> 0;
  for (const character of value) {
    hash ^= character.codePointAt(0) as number;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function bibtexKey(post: CiteKeySource, settings: SiteSettings): string {
  const year = dateParts(post.publishedAt).year;
  const candidate = `${fold(familyPart(authorOf(post, settings)))}${year}${titleWord(post.title)}`;
  if (/[a-z]/.test(candidate)) return candidate;
  const fromSlug = fold(post.slug);
  if (fromSlug) return fromSlug;
  // A Chinese title and slug leave no ASCII at all: cite under a stable hash.
  return `post-${year || 'nd'}-${hash31(post.slug).toString(36).slice(0, 4)}`;
}

export function buildCitations(post: Post, settings: SiteSettings, ui: Lang): Citation[] {
  const date = dateParts(post.publishedAt);
  const author = authorOf(post, settings);
  const site = siteOf(post, settings);
  const url = absoluteUrl(postUrl(post));
  const title = post.title.trim();
  const subtitle = post.subtitle.trim();
  const invertedAuthor = author ? invert(author) : '';

  const chicagoDate = date.month && date.day
    ? `${monthName(MONTHS, date.month)} ${Number(date.day)}${date.year ? `, ${date.year}` : ''}`
    : '';

  const chicago = sentence([
    invertedAuthor && `${invertedAuthor}.`,
    date.year && `${date.year}.`,
    title && `"${title}${subtitle ? `: ${subtitle}` : ''}."`,
    site && `${site}.`,
    chicagoDate && `${chicagoDate}.`,
    `${url}.`,
  ]);

  const mlaDate = date.year
    ? (date.month && date.day
      ? `${Number(date.day)} ${monthName(MLA_MONTHS, date.month)} ${date.year}`
      : date.year)
    : '';
  const mlaTail = [site, mlaDate].filter(Boolean).join(', ');

  const mla = sentence([
    invertedAuthor && `${invertedAuthor}.`,
    title && `"${title}."`,
    subtitle && `${subtitle}.`,
    mlaTail ? `${mlaTail}, ${url}` : url,
  ]);

  const isoDate = date.year
    ? (date.month && date.day ? `${date.year}-${date.month}-${date.day}` : date.year)
    : '';

  // GB/T 7714 puts an access date after the publication date; it is unknowable
  // at build time, so the bracketed slot is left out rather than invented.
  const gbt = sentence([
    author && `${author}.`,
    title && `${title}${subtitle ? `: ${subtitle}` : ''}[EB/OL].`,
    isoDate && `(${isoDate}).`,
    `${url}.`,
  ]);

  const rawFields: Array<[string, string]> = [
    ['author', invertedAuthor ? tex(invertedAuthor) : ''],
    ['title', tex(title)],
    ['year', date.year],
    ['month', date.month ? String(Number(date.month)) : ''],
    ['url', url],
    ['langid', LANGID[post.language]],
    ['note', subtitle ? tex(subtitle) : ''],
  ];
  const fields = rawFields.filter(([, value]) => Boolean(value));

  const bibtex = `@online{${bibtexKey(post, settings)},\n${fields.map(([name, value]) => `  ${name} = {${value}},`).join('\n')}\n}`;

  return [
    { id: 'chicago', label: t(ui, 'cite.chicago'), text: chicago },
    { id: 'mla', label: t(ui, 'cite.mla'), text: mla },
    { id: 'gbt', label: t(ui, 'cite.gbt'), text: gbt },
    { id: 'bibtex', label: t(ui, 'cite.bibtex'), text: bibtex },
  ];
}
