import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');
const errors = [];
const warnings = [];

function error(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function readJSON(relative) {
  const full = path.join(CONTENT, relative);
  if (!fs.existsSync(full)) {
    error(`Missing content file: ${relative}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (parseError) {
    error(`Invalid JSON in ${relative}: ${parseError.message}`);
    return null;
  }
}

function isDate(value) {
  if (typeof value !== 'string' || !value) return false;
  return /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?Z?)?$/.test(value) && !Number.isNaN(Date.parse(value));
}

function dateOnly(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '';
}

function today() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

function localFileExists(url) {
  if (!url) return true;
  if (/^https?:\/\//i.test(url)) return true;
  if (!url.startsWith('/')) return true;
  return fs.existsSync(path.join(ROOT, 'public', url.replace(/^\//, '')));
}

const SLUG = /^[\p{Letter}\p{Number}]+(?:-[\p{Letter}\p{Number}]+)*$/u;
const LANGS = ['en', 'zh', 'ja'];

/* Site ------------------------------------------------------------------ */

const site = readJSON('site.json');
if (site) {
  if (!site.title || !site.displayName) error('site.json: title and displayName are required.');
  if (!LANGS.includes(site.defaultLanguage)) error('site.json: defaultLanguage must be en, zh, or ja.');
  if (!['dark', 'light'].includes(site.defaultTheme)) error('site.json: defaultTheme must be dark or light.');
  for (const lang of LANGS) {
    if (!site.titles?.[lang]) error(`site.json: titles.${lang} is missing.`);
    if (!site.displayNames?.[lang]) error(`site.json: displayNames.${lang} is missing.`);
    if (!site.descriptions?.[lang]) error(`site.json: descriptions.${lang} is missing.`);
    if (!site.footer?.[lang]) error(`site.json: footer.${lang} is missing.`);
  }
  if (!localFileExists(site.defaultCover)) warn(`site.json: default cover not found: ${site.defaultCover}`);
}

/* Posts ----------------------------------------------------------------- */

const postsDir = path.join(CONTENT, 'posts');
const posts = [];
const slugs = new Map();
const tags = new Set((readJSON('tags.json') || []).map((tag) => tag.name));
const collections = readJSON('collections.json') || [];
const collectionIds = new Set(collections.map((collection) => collection.id));

if (!fs.existsSync(postsDir)) {
  error('content/posts directory is missing.');
} else {
  for (const file of fs.readdirSync(postsDir).filter((name) => name.endsWith('.md'))) {
    let parsed;
    try {
      parsed = matter(fs.readFileSync(path.join(postsDir, file), 'utf8'));
    } catch (readError) {
      error(`posts/${file}: cannot parse front matter (${readError.message}).`);
      continue;
    }
    const data = parsed.data;
    const slug = data.slug || file.replace(/\.md$/, '');
    const label = `posts/${file}`;

    if (slugs.has(slug)) error(`${label}: duplicate slug “${slug}” (also in ${slugs.get(slug)}).`);
    slugs.set(slug, file);
    if (!SLUG.test(slug)) error(`${label}: slug “${slug}” contains unsupported characters.`);
    if (!LANGS.includes(data.language)) error(`${label}: language must be en, zh, or ja.`);
    if (!data.title) error(`${label}: title is required.`);
    if (!['published', 'draft', 'scheduled'].includes(data.status)) error(`${label}: status must be published, draft, or scheduled.`);
    if (!['public', 'unlisted'].includes(data.visibility ?? 'public')) error(`${label}: visibility must be public or unlisted.`);
    if (!isDate(data.publishedAt)) error(`${label}: publishedAt must be a valid date.`);

    if (data.status !== 'published') {
      error(`${label}: unpublished content must not be committed. Keep drafts and scheduled pieces in the browser CMS (IndexedDB).`);
    }
    if (dateOnly(data.publishedAt) && dateOnly(data.publishedAt) > today()) {
      error(`${label}: publication date is in the future. Scheduled content must stay in the browser CMS.`);
    }
    if (data.createdAt && !isDate(data.createdAt)) error(`${label}: createdAt is not a valid date.`);
    if (data.updatedAt && !isDate(data.updatedAt)) error(`${label}: updatedAt is not a valid date.`);

    for (const tag of data.tags ?? []) {
      if (!tags.has(tag)) warn(`${label}: tag “${tag}” is not registered in content/tags.json.`);
    }
    for (const id of data.collections ?? []) {
      if (!collectionIds.has(id)) error(`${label}: collection “${id}” does not exist in content/collections.json.`);
    }
    if (data.featuredImage && !localFileExists(data.featuredImage)) warn(`${label}: featured image not found: ${data.featuredImage}`);
    if (!parsed.content.trim()) warn(`${label}: body is empty.`);

    posts.push({ ...data, slug });
  }
}

/* Tags ------------------------------------------------------------------ */

const tagSlugs = new Map();
for (const tag of readJSON('tags.json') || []) {
  if (!tag.name) error('tags.json: every entry needs a name.');
  const slug = tag.name.normalize('NFKC').trim().toLowerCase().replace(/['"“”‘’·]/g, '').replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-+|-+$/g, '');
  if (!slug) error(`tags.json: “${tag.name}” produces an empty URL slug.`);
  if (tagSlugs.has(slug)) error(`tags.json: “${tag.name}” and “${tagSlugs.get(slug)}” share the URL slug “${slug}”.`);
  tagSlugs.set(slug, tag.name);
}

/* Collections ----------------------------------------------------------- */

const collectionSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const seenCollections = new Set();
for (const collection of collections) {
  if (!collection.id || !collection.title) error('collections.json: every collection needs an id and title.');
  if (!collectionSlug.test(collection.id)) error(`collections.json: id “${collection.id}” must use lowercase letters, numbers and hyphens.`);
  if (seenCollections.has(collection.id)) error(`collections.json: duplicate collection id “${collection.id}”.`);
  seenCollections.add(collection.id);
  for (const slug of collection.order ?? []) {
    if (!posts.some((post) => post.slug === slug)) warn(`collections.json: “${collection.id}” references unknown post “${slug}”.`);
  }
}

/* Language pages -------------------------------------------------------- */

// A reference to a deleted essay or a moved image costs one card on one page.
// Failing the build over it would take the whole site offline, so these are
// warnings; malformed data and committed drafts stay hard errors.

for (const lang of LANGS) {
  const home = readJSON(`home/${lang}.json`);
  if (home) {
    if (!home.hero?.headline) error(`home/${lang}.json: hero.headline is required.`);
    if (!localFileExists(home.hero?.photo)) warn(`home/${lang}.json: portrait not found: ${home.hero?.photo}`);
    for (const slug of home.featuredPosts ?? []) {
      if (!posts.some((post) => post.slug === slug)) warn(`home/${lang}.json: featured post “${slug}” does not exist.`);
    }
    for (const id of home.featuredCollections ?? []) {
      if (!collectionIds.has(id)) warn(`home/${lang}.json: featured collection “${id}” does not exist.`);
    }
    const validSections = ['about', 'interests', 'latest', 'collections', 'resources', 'sites'];
    for (const section of home.sections ?? []) {
      if (!validSections.includes(section)) error(`home/${lang}.json: unknown section “${section}”.`);
    }
  }

  const cv = readJSON(`cv/${lang}.json`);
  if (cv) {
    if (!cv.title) error(`cv/${lang}.json: title is required.`);
    const ids = new Set();
    for (const section of cv.sections ?? []) {
      if (!section.id || !section.title) error(`cv/${lang}.json: every section needs an id and title.`);
      if (ids.has(section.id)) error(`cv/${lang}.json: duplicate section id “${section.id}”.`);
      ids.add(section.id);
    }
    if (cv.pdf?.url && !localFileExists(cv.pdf.url)) warn(`cv/${lang}.json: PDF not found: ${cv.pdf.url}`);
  }

  const statement = readJSON(`statement/${lang}.json`);
  if (statement && !statement.title) error(`statement/${lang}.json: title is required.`);

  const recent = readJSON(`recent-research/${lang}.json`);
  if (recent && !recent.title) error(`recent-research/${lang}.json: title is required.`);

  const resources = readJSON(`resources/${lang}.json`);
  if (resources) {
    const categoryIds = new Set();
    for (const category of resources.categories ?? []) {
      if (!category.id || !category.name) error(`resources/${lang}.json: every category needs an id and name.`);
      if (categoryIds.has(category.id)) error(`resources/${lang}.json: duplicate category id “${category.id}”.`);
      categoryIds.add(category.id);
    }
    const itemIds = new Set();
    for (const item of resources.items ?? []) {
      if (!item.id || !item.name) error(`resources/${lang}.json: every resource needs an id and name.`);
      if (itemIds.has(item.id)) error(`resources/${lang}.json: duplicate resource id “${item.id}”.`);
      itemIds.add(item.id);
      if (!/^https?:\/\//i.test(item.url || '')) error(`resources/${lang}.json: “${item.name}” needs an http(s) URL.`);
      if (!categoryIds.has(item.category)) error(`resources/${lang}.json: “${item.name}” points to missing category “${item.category}”.`);
      if (item.image && !localFileExists(item.image)) warn(`resources/${lang}.json: image not found: ${item.image}`);
      if (item.addedAt && !isDate(item.addedAt)) error(`resources/${lang}.json: “${item.name}” has an invalid addedAt date.`);
    }
    const home = readJSON(`home/${lang}.json`);
    for (const id of home?.featuredResources ?? []) {
      if (!itemIds.has(id)) warn(`home/${lang}.json: featured resource “${id}” does not exist in resources/${lang}.json.`);
    }
  }
}

/* Report ---------------------------------------------------------------- */

for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const issue of errors) console.error(`ERROR ${issue}`);

if (errors.length) {
  console.error(`\nContent validation failed with ${errors.length} error(s).`);
  process.exit(1);
}

console.log(`Content validation passed (${posts.length} post${posts.length === 1 ? '' : 's'}, ${tags.size} tags, ${collections.length} collections).`);
if (warnings.length) console.log(`${warnings.length} warning(s).`);
