import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getPublicPosts, getSettings } from '../lib/content';
import { postUrl, SITE } from '../lib/url';

export const GET: APIRoute = () => {
  const settings = getSettings();
  const posts = getPublicPosts();

  return rss({
    title: settings.titles?.en || settings.title,
    description: settings.descriptions.en,
    site: SITE,
    xmlns: { dc: 'http://purl.org/dc/elements/1.1/' },
    customData: '<language>en</language>',
    trailingSlash: true,
    items: posts.map((post) => ({
      title: post.title,
      link: postUrl(post),
      pubDate: new Date(post.publishedAt),
      description: post.excerpt,
      categories: post.tags,
      customData: `<dc:language>${post.language === 'zh' ? 'zh-Hant' : post.language}</dc:language>`,
    })),
  });
};
