export type Lang = 'en' | 'zh' | 'ja';
export type PostStatus = 'draft' | 'published' | 'scheduled';
export type Visibility = 'public' | 'unlisted';
export type Theme = 'dark' | 'light';

export const LANGS: Lang[] = ['en', 'zh', 'ja'];

export const LANG_LABEL: Record<Lang, string> = {
  en: 'English',
  zh: '繁體中文',
  ja: '日本語',
};

export const LANG_SHORT: Record<Lang, string> = {
  en: 'EN',
  zh: '繁',
  ja: '日',
};

export const LANG_HTML: Record<Lang, string> = {
  en: 'en',
  zh: 'zh-Hant',
  ja: 'ja',
};

export const LANG_LOCALE: Record<Lang, string> = {
  en: 'en-GB',
  zh: 'zh-Hant-TW',
  ja: 'ja-JP',
};

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'zh' || value === 'ja';
}

export interface PostMeta {
  title: string;
  subtitle: string;
  slug: string;
  language: Lang;
  excerpt: string;
  createdAt: string;
  publishedAt: string;
  updatedAt: string;
  status: PostStatus;
  tags: string[];
  collections: string[];
  featuredImage: string;
  visibility: Visibility;
}

export interface Post extends PostMeta {
  body: string;
}

export interface SiteSettings {
  title: string;
  displayName: string;
  titles: Record<Lang, string>;
  displayNames: Record<Lang, string>;
  defaultLanguage: Lang;
  defaultTheme: Theme;
  email: string;
  github: string;
  defaultCover: string;
  descriptions: Record<Lang, string>;
  footer: Record<Lang, string>;
  analytics: {
    cloudflareToken: string;
  };
}

export interface HeroContent {
  kicker: string;
  headline: string;
  intro: string;
  photo: string;
  photoAlt: string;
}

export type HomeSection = 'about' | 'interests' | 'latest' | 'collections' | 'resources' | 'sites';

export interface HomeContent {
  hero: HeroContent;
  about: { title: string; body: string };
  interests: { title: string; items: string[] };
  featuredPosts: string[];
  featuredCollections: string[];
  featuredResources: string[];
  sections: HomeSection[];
}

export interface CVSection {
  id: string;
  title: string;
  body: string;
}

export interface CVContent {
  title: string;
  intro: string;
  sections: CVSection[];
  pdf: { url: string; label: string };
}

export interface StatementContent {
  title: string;
  intro: string;
  body: string;
}

export interface ResourceCategory {
  id: string;
  name: string;
  description: string;
}

export interface ResourceItem {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  tags: string[];
  language: Lang | 'multi';
  image: string;
  notes: string;
  addedAt: string;
  featured: boolean;
}

export interface ResourcesContent {
  title: string;
  intro: string;
  categories: ResourceCategory[];
  items: ResourceItem[];
}

export interface TagRecord {
  name: string;
}

export interface CollectionRecord {
  id: string;
  title: string;
  description: string;
  order: string[];
}

export interface SearchEntry {
  title: string;
  url: string;
  lang: Lang;
  category: 'post' | 'home' | 'cv' | 'statement' | 'resources';
  excerpt: string;
  text: string;
}
