import { getCollections, getPublicPosts, getTags } from './content';
import { LANGS, type CollectionRecord, type Lang, type TagRecord } from './types';
import { postDateParts } from './url';

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g;

/** A corpus measure that treats 漢字 and words as comparable units of reading. */
export function countWords(body: string): number {
  const cjk = (body.match(CJK) ?? []).length;
  const latin = body
    .replace(CJK, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$[^$]*\$/g, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[`*_>#|~-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return cjk + latin;
}

export type CorpusEntry = {
  slug: string;
  title: string;
  lang: Lang;
  year: string;
  month: string;
  words: number;
  minutes: number;
  tags: string[];
};

export type CorpusStats = {
  entries: CorpusEntry[];
  posts: number;
  words: number;
  median: number;
  span: { from: string; to: string } | null;
  byYear: { year: string; count: number; words: number }[];
  byLang: { lang: Lang; count: number; words: number }[];
  byTag: { tag: string; count: number }[];
  peak: number;
};

export function corpusEntries(posts = getPublicPosts()): CorpusEntry[] {
  return posts.map((post) => {
    const { year, month } = postDateParts(post);
    return {
      slug: post.slug,
      title: post.title,
      lang: post.language,
      year,
      month,
      words: countWords(post.body),
      minutes: Math.max(1, Math.round(countWords(post.body) / (post.language === 'en' ? 220 : 400))),
      tags: post.tags,
    };
  });
}

export function corpusStats(posts = getPublicPosts()): CorpusStats {
  const entries = corpusEntries(posts).sort(
    (a, b) => `${b.year}${b.month}`.localeCompare(`${a.year}${a.month}`),
  );
  const words = entries.map((entry) => entry.words);
  const sorted = [...words].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length
    ? sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : 0;

  const years = new Map<string, { count: number; words: number }>();
  for (const entry of entries) {
    const bucket = years.get(entry.year) ?? { count: 0, words: 0 };
    bucket.count += 1;
    bucket.words += entry.words;
    years.set(entry.year, bucket);
  }

  const langs = LANGS.map((lang) => ({
    lang,
    count: entries.filter((entry) => entry.lang === lang).length,
    words: entries.filter((entry) => entry.lang === lang).reduce((total, entry) => total + entry.words, 0),
  })).filter((item) => item.count > 0);

  const tagCounts = new Map<string, number>();
  for (const entry of entries) {
    for (const tag of entry.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }

  const byYear = [...years.entries()]
    .map(([year, bucket]) => ({ year, ...bucket }))
    .sort((a, b) => b.year.localeCompare(a.year));

  return {
    entries,
    posts: entries.length,
    words: words.reduce((total, value) => total + value, 0),
    median,
    span: entries.length
      ? { from: entries[entries.length - 1].year, to: entries[0].year }
      : null,
    byYear,
    byLang: langs,
    byTag: [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 12),
    peak: byYear.reduce((max, item) => Math.max(max, item.count), 0),
  };
}

export type NetworkKind = 'essay' | 'tag' | 'collection';

export type NetworkNode = {
  id: string;
  kind: NetworkKind;
  label: string;
  lang?: Lang;
  href?: string;
  x: number;
  y: number;
  r: number;
  degree: number;
};

export type NetworkLink = { source: string; target: string; weight: number };

export type Network = { nodes: NetworkNode[]; links: NetworkLink[] };

function seeded(seed: string): () => number {
  let state = 2166136261;
  for (const character of seed) {
    state ^= character.charCodeAt(0);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}

/**
 * A deterministic force layout: essays attract the tags and collections they
 * carry, every node repels every other. Coordinates land in a 0–100 box so the
 * SVG can scale with its column.
 */
export function buildNetwork(
  posts = getPublicPosts(),
  tags: TagRecord[] = getTags(),
  collections: CollectionRecord[] = getCollections(),
): Network {
  const nodes: NetworkNode[] = [];
  const links: NetworkLink[] = [];
  const random = seeded(`wx:${posts.length}:${tags.length}:${collections.length}`);

  for (const post of posts) {
    nodes.push({
      id: `essay:${post.slug}`,
      kind: 'essay',
      label: post.title,
      lang: post.language,
      href: `/blog/${postDateParts(post).year}/${postDateParts(post).month}/${post.slug}/`,
      x: 0,
      y: 0,
      r: 0,
      degree: 0,
    });
  }
  for (const tag of tags) {
    if (posts.some((post) => post.tags.includes(tag.name))) {
      nodes.push({ id: `tag:${tag.name}`, kind: 'tag', label: tag.name, x: 0, y: 0, r: 0, degree: 0 });
    }
  }
  for (const collection of collections) {
    if (posts.some((post) => post.collections.includes(collection.id))) {
      nodes.push({ id: `collection:${collection.id}`, kind: 'collection', label: collection.title, x: 0, y: 0, r: 0, degree: 0 });
    }
  }

  const index = new Map(nodes.map((node, position) => [node.id, position]));
  for (const post of posts) {
    const source = index.get(`essay:${post.slug}`);
    if (source === undefined) continue;
    for (const tag of post.tags) {
      const target = index.get(`tag:${tag}`);
      if (target === undefined) continue;
      links.push({ source: `essay:${post.slug}`, target: `tag:${tag}`, weight: 1 });
      nodes[source].degree += 1;
      nodes[target].degree += 1;
    }
    for (const id of post.collections) {
      const target = index.get(`collection:${id}`);
      if (target === undefined) continue;
      links.push({ source: `essay:${post.slug}`, target: `collection:${id}`, weight: 2 });
      nodes[source].degree += 2;
      nodes[target].degree += 1;
    }
  }

  // Two essays that share a tag are pulled together as well.
  for (const [left, right] of pairs(posts)) {
    const shared = left.tags.filter((tag) => right.tags.includes(tag)).length;
    if (!shared) continue;
    links.push({ source: `essay:${left.slug}`, target: `essay:${right.slug}`, weight: shared });
    const a = index.get(`essay:${left.slug}`);
    const b = index.get(`essay:${right.slug}`);
    if (a !== undefined && b !== undefined) {
      nodes[a].degree += 1;
      nodes[b].degree += 1;
    }
  }

  // An essay that links to another one cites it: a stronger, directed pull.
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  for (const post of posts) {
    for (const match of post.body.matchAll(/\/blog\/\d{4}\/\d{2}\/([^/?#\s)]+)\/?/g)) {
      const target = bySlug.get(match[1]);
      if (!target || target.slug === post.slug) continue;
      links.push({ source: `essay:${post.slug}`, target: `essay:${target.slug}`, weight: 2 });
      const a = index.get(`essay:${post.slug}`);
      const b = index.get(`essay:${target.slug}`);
      if (a !== undefined && b !== undefined) {
        nodes[a].degree += 1;
        nodes[b].degree += 1;
      }
    }
  }

  const radius = 38;
  for (const node of nodes) {
    const angle = random() * Math.PI * 2;
    const distance = radius * (node.kind === 'essay' ? 0.55 + random() * 0.45 : 0.85 + random() * 0.3);
    node.x = 50 + Math.cos(angle) * distance;
    node.y = 50 + Math.sin(angle) * distance;
  }

  const ideal = (link: NetworkLink) => {
    const kinds = `${link.source.split(':')[0]}-${link.target.split(':')[0]}`;
    if (kinds.includes('collection')) return 30;
    if (kinds === 'essay-essay') return 26;
    return 18;
  };

  let temperature = 6;
  for (let iteration = 0; iteration < 260; iteration += 1) {
    const forces = nodes.map(() => ({ x: 0, y: 0 }));

    for (const [a, b] of pairs(nodes.map((_, position) => position))) {
      const dx = nodes[a].x - nodes[b].x;
      const dy = nodes[a].y - nodes[b].y;
      const distance = Math.max(0.6, Math.hypot(dx, dy));
      const push = (46 / (distance * distance)) * 1.6;
      forces[a].x += (dx / distance) * push;
      forces[a].y += (dy / distance) * push;
      forces[b].x -= (dx / distance) * push;
      forces[b].y -= (dy / distance) * push;
    }

    for (const link of links) {
      const a = index.get(link.source);
      const b = index.get(link.target);
      if (a === undefined || b === undefined) continue;
      const dx = nodes[b].x - nodes[a].x;
      const dy = nodes[b].y - nodes[a].y;
      const distance = Math.max(0.4, Math.hypot(dx, dy));
      const pull = (distance - ideal(link)) * 0.022 * (1 + link.weight * 0.15);
      forces[a].x += (dx / distance) * pull;
      forces[a].y += (dy / distance) * pull;
      forces[b].x -= (dx / distance) * pull;
      forces[b].y -= (dy / distance) * pull;
    }

    for (const [position, node] of nodes.entries()) {
      forces[position].x += (50 - node.x) * 0.012;
      forces[position].y += (50 - node.y) * 0.012;
      node.x = Math.min(96, Math.max(4, node.x + Math.max(-temperature, Math.min(temperature, forces[position].x))));
      node.y = Math.min(96, Math.max(4, node.y + Math.max(-temperature, Math.min(temperature, forces[position].y))));
    }

    temperature *= 0.985;
  }

  for (const node of nodes) {
    node.r = node.kind === 'essay'
      ? 1.5 + Math.min(2.6, node.degree * 0.28)
      : node.kind === 'collection'
        ? 2.4
        : 1.8;
  }

  return { nodes, links };
}

function pairs<T>(items: T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let a = 0; a < items.length; a += 1) {
    for (let b = a + 1; b < items.length; b += 1) out.push([items[a], items[b]]);
  }
  return out;
}
