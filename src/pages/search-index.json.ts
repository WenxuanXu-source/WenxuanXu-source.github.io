import type { APIRoute } from 'astro';
import {
  getCV, getHome, getPublicPosts, getRecentResearch, getResources, getStatement,
} from '../lib/content';
import { markdownToText } from '../lib/markdown';
import { LANGS, type Lang, type SearchEntry } from '../lib/types';
import { postUrl, recentResearchPath, sectionUrl } from '../lib/url';
import { t } from '../lib/i18n';

function compact(...values: string[]): string {
  return values.filter(Boolean).join(' \n ').replace(/\s+/g, ' ').trim();
}

export const GET: APIRoute = () => {
  const entries: SearchEntry[] = [];

  for (const post of getPublicPosts()) {
    entries.push({
      title: post.title,
      url: postUrl(post),
      lang: post.language,
      category: 'post',
      excerpt: post.excerpt,
      text: compact(post.subtitle, post.tags.join(' '), markdownToText(post.body)),
    });
  }

  for (const lang of LANGS) {
    const home = getHome(lang);
    entries.push({
      title: `${home.hero.headline} — ${t(lang, 'nav.home')}`,
      url: sectionUrl(lang, ''),
      lang,
      category: 'home',
      excerpt: home.hero.intro,
      text: compact(
        markdownToText(home.about.body),
        home.interests.items.join(' '),
        t(lang, 'home.latest'),
        t(lang, 'home.collections'),
        t(lang, 'home.resources'),
      ),
    });

    const cv = getCV(lang);
    for (const section of cv.sections) {
      entries.push({
        title: `${cv.title} — ${section.title}`,
        url: `${sectionUrl(lang, 'cv')}#${section.id}`,
        lang,
        category: 'cv',
        excerpt: markdownToText(section.body).slice(0, 160),
        text: compact(section.title, markdownToText(section.body)),
      });
    }

    const statement = getStatement(lang);
    entries.push({
      title: statement.title,
      url: sectionUrl(lang, 'statement'),
      lang,
      category: 'statement',
      excerpt: statement.intro || markdownToText(statement.body).slice(0, 160),
      text: compact(statement.intro, markdownToText(statement.body)),
    });

    const recent = getRecentResearch(lang);
    entries.push({
      title: recent.title,
      url: recentResearchPath(lang),
      lang,
      category: 'statement',
      excerpt: recent.intro || markdownToText(recent.body).slice(0, 160),
      text: compact(recent.intro, markdownToText(recent.body)),
    });

    const resources = getResources(lang);
    entries.push({
      title: resources.title,
      url: sectionUrl(lang, 'resources'),
      lang,
      category: 'resources',
      excerpt: resources.intro,
      text: compact(
        resources.intro,
        resources.categories.map((category) => `${category.name} ${category.description}`).join(' '),
        resources.items.map((item) => `${item.name} ${item.description} ${item.tags.join(' ')} ${item.notes}`).join(' '),
      ),
    });

    for (const item of resources.items) {
      entries.push({
        title: item.name,
        url: `${sectionUrl(lang, 'resources')}#res-${item.id}`,
        lang: item.language === 'multi' ? lang : (item.language as Lang),
        category: 'resources',
        excerpt: item.description,
        text: compact(item.description, item.tags.join(' '), item.notes),
      });
    }
  }

  return new Response(JSON.stringify(entries), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
