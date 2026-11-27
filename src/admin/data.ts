import { getFile, getTree } from './github';
import { parsePostFile, type PostFile } from './posts';
import { mediaFromPath, type MediaFile } from './media';
import type {
  CollectionRecord, CVContent, HomeContent, Lang, ResourcesContent, SiteSettings, TagRecord,
} from '../lib/types';

const JSON_PATHS = {
  site: 'content/site.json',
  homeEn: 'content/home/en.json',
  homeZh: 'content/home/zh.json',
  homeJa: 'content/home/ja.json',
  cvEn: 'content/cv/en.json',
  cvZh: 'content/cv/zh.json',
  cvJa: 'content/cv/ja.json',
  resourcesEn: 'content/resources/en.json',
  resourcesZh: 'content/resources/zh.json',
  resourcesJa: 'content/resources/ja.json',
  collections: 'content/collections.json',
  tags: 'content/tags.json',
} as const;

export const JSON_FILE_PATHS: Record<string, string> = {
  site: JSON_PATHS.site,
  'home.en': JSON_PATHS.homeEn,
  'home.zh': JSON_PATHS.homeZh,
  'home.ja': JSON_PATHS.homeJa,
  'cv.en': JSON_PATHS.cvEn,
  'cv.zh': JSON_PATHS.cvZh,
  'cv.ja': JSON_PATHS.cvJa,
  'resources.en': JSON_PATHS.resourcesEn,
  'resources.zh': JSON_PATHS.resourcesZh,
  'resources.ja': JSON_PATHS.resourcesJa,
  collections: JSON_PATHS.collections,
  tags: JSON_PATHS.tags,
};

export interface AdminData {
  settings: SiteSettings;
  home: Record<Lang, HomeContent>;
  cv: Record<Lang, CVContent>;
  resources: Record<Lang, ResourcesContent>;
  collections: CollectionRecord[];
  tags: TagRecord[];
  posts: PostFile[];
  media: MediaFile[];
  shas: Record<string, string>;
  loadedAt: string;
}

function parseJson<T>(text: string, path: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${path} is not valid JSON.`);
  }
}

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await run(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function loadAdminData(): Promise<AdminData> {
  const shas: Record<string, string> = {};
  const files = await Promise.all(
    Object.entries(JSON_FILE_PATHS).map(async ([key, path]) => {
      const file = await getFile(path);
      shas[path] = file.sha;
      return [key, file.text] as const;
    }),
  );
  const json = Object.fromEntries(files) as Record<string, string>;

  const settings = parseJson<SiteSettings>(json.site, JSON_PATHS.site);
  const home = {
    en: parseJson<HomeContent>(json['home.en'], JSON_PATHS.homeEn),
    zh: parseJson<HomeContent>(json['home.zh'], JSON_PATHS.homeZh),
    ja: parseJson<HomeContent>(json['home.ja'], JSON_PATHS.homeJa),
  };
  const cv = {
    en: parseJson<CVContent>(json['cv.en'], JSON_PATHS.cvEn),
    zh: parseJson<CVContent>(json['cv.zh'], JSON_PATHS.cvZh),
    ja: parseJson<CVContent>(json['cv.ja'], JSON_PATHS.cvJa),
  };
  const resources = {
    en: parseJson<ResourcesContent>(json['resources.en'], JSON_PATHS.resourcesEn),
    zh: parseJson<ResourcesContent>(json['resources.zh'], JSON_PATHS.resourcesZh),
    ja: parseJson<ResourcesContent>(json['resources.ja'], JSON_PATHS.resourcesJa),
  };
  const collections = parseJson<CollectionRecord[]>(json.collections, JSON_PATHS.collections);
  const tags = parseJson<TagRecord[]>(json.tags, JSON_PATHS.tags);

  const tree = await getTree();
  const postEntries = tree.filter((entry) => /^content\/posts\/[^/]+\.md$/.test(entry.path));
  const posts = await mapLimit(postEntries, 4, async (entry) => {
    const file = await getFile(entry.path);
    return parsePostFile(file.text, entry.path, file.sha);
  });
  posts.sort((a, b) => Date.parse(b.post.publishedAt) - Date.parse(a.post.publishedAt) || a.post.title.localeCompare(b.post.title));

  const media = tree
    .filter((entry) => entry.path.startsWith('public/uploads/'))
    .map((entry) => mediaFromPath(entry.path, entry.size ?? 0, entry.sha))
    .filter((file) => file.kind !== 'other');

  return {
    settings,
    home,
    cv,
    resources,
    collections,
    tags,
    posts,
    media,
    shas,
    loadedAt: new Date().toISOString(),
  };
}
