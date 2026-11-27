import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const SITE = 'https://www.wenxuanxu.uk';

function unlistedPaths() {
  const dir = path.join(process.cwd(), 'content', 'posts');
  if (!fs.existsSync(dir)) return new Set();
  const paths = new Set();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.md')) continue;
    try {
      const data = matter(fs.readFileSync(path.join(dir, file), 'utf8')).data;
      if (data.visibility === 'unlisted') {
        const date = new Date(data.publishedAt);
        const yyyy = date.getUTCFullYear();
        const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
        paths.add(`/blog/${yyyy}/${mm}/${data.slug}/`);
      }
    } catch {
      // Validation reports malformed files; the sitemap simply skips them.
    }
  }
  return paths;
}

export default defineConfig({
  site: SITE,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    react(),
    sitemap({
      filter: (page) => {
        const pathname = new URL(page).pathname;
        if (pathname.startsWith('/admin')) return false;
        if (/^\/(en|zh|ja)\/blog\/\d{4}\//.test(pathname)) return false;
        return !unlistedPaths().has(pathname);
      },
      i18n: {
        defaultLocale: 'en',
        locales: {
          en: 'en',
          zh: 'zh-Hant',
          ja: 'ja',
        },
      },
    }),
  ],
  vite: {
    build: {
      assetsInlineLimit: 2048,
    },
  },
});
