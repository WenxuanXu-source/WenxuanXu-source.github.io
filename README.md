# Wenxuan Xu's Blog

A multilingual personal website, essay blog, and digital-humanities resource shelf for **Wenxuan Xu (徐文軒)**.

- Production: <https://www.wenxuanxu.uk>
- Repository: <https://github.com/WenxuanXu-source/WenxuanXu-source.github.io>
- Hosting: GitHub Pages · GitHub Actions · GitHub API
- Stack: Astro 7 · TypeScript · React islands (administration only) · Markdown

The site has four principal sections — **Front Page**, **Curriculum Vitae**, **Blog**, and **Online Resources** — in English, Traditional Chinese (繁體中文), and Japanese. There is no comment system, no server, no database, and no paid CMS.

---

## 1. Architecture

```
/
├── content/                     # Content stored in the repository
│   ├── posts/*.md               # Published essays (Markdown + YAML front matter)
│   ├── home/{en,zh,ja}.json     # Independent front-page versions
│   ├── cv/{en,zh,ja}.json       # Independent CV versions
│   ├── resources/{en,zh,ja}.json# Independent resource directories
│   ├── collections.json         # Shared essay collections
│   ├── tags.json                # Shared tag registry
│   └── site.json                # Identity, defaults, footer, analytics
├── public/
│   ├── images/                  # Default cover, OG image, portrait placeholder
│   ├── uploads/                 # Media uploaded through the CMS
│   ├── favicon/
│   ├── scripts/theme-init.js
│   ├── robots.txt
│   └── CNAME                    # www.wenxuanxu.uk
├── src/
│   ├── admin/                   # React CMS (loaded only at /admin)
│   ├── components/              # Public Astro components
│   ├── layouts/                 # Public and admin layouts
│   ├── lib/                     # Content loading, Markdown, i18n, URLs
│   ├── pages/                   # Routes and endpoints
│   ├── styles/                  # Design system, prose, pages, admin
│   └── types/
├── scripts/
│   ├── validate-content.mjs     # CI content validation
│   └── mock-github-api.mjs      # Local CMS testing only
├── .github/workflows/deploy.yml
├── astro.config.mjs
└── package.json
```

### Public routes

| Route | Content |
| --- | --- |
| `/`, `/zh/`, `/ja/` | Front page in each language |
| `/cv/`, `/zh/cv/`, `/ja/cv/` | CV in each language |
| `/resources/`, `/zh/resources/`, `/ja/resources/` | Resource directory in each language |
| `/blog/`, `/zh/blog/`, `/ja/blog/` | Blog index (interface language varies) |
| `/blog/YYYY/MM/slug/` | Canonical essay URL (one content language per essay) |
| `/{en,zh,ja}/blog/YYYY/MM/slug/` | Interface-language variants of an essay, canonicalised to the URL above |
| `/blog/archive/` (+ `zh`, `ja`) | Year/month archive |
| `/blog/timeline/` (+ `zh`, `ja`) | Publication timeline with corpus metrics |
| `/blog/network/` (+ `zh`, `ja`) | Essay–tag–collection graph |
| `/blog/tag/<slug>/` | Tag listing |
| `/blog/collection/<id>/` | Collection listing |
| `/admin/` | Administration (noindex, excluded from sitemap) |
| `/rss.xml`, `/sitemap-index.xml`, `/search-index.json` | Feeds and indexes |

Language rules:

- Front Page, CV, and Online Resources have three independently edited versions.
- Each essay has its own language. Articles are never machine-translated.
- Blog index and archive exist in three interface languages. An article always keeps its own content language, and also has interface variants (`/en/…`, `/zh/…`, `/ja/…`) so the surrounding navigation can be switched without translating the essay. Every article variant declares the unprefixed URL as canonical and is excluded from the sitemap.
- The language selector stores the visitor's preference in `localStorage`; the default front page `/` redirects returning visitors to their preferred language. Explicit localized URLs are never redirected away from.

---

## 2. Local development

Requirements: **Node.js 22+** and npm.

```bash
npm install
npm run dev        # http://127.0.0.1:4321
```

Useful commands:

```bash
npm run validate   # content integrity checks (also runs in CI)
npm run check      # Astro + TypeScript diagnostics
npm run build      # static build into dist/
npm run preview    # serve the built site
```

### Testing the CMS without touching GitHub

The administration interface talks to the GitHub API. For local testing, a mock server is included:

```bash
# terminal 1 — mock API; writes repository files directly
npm run mock-api

# terminal 2 — dev server pointed at the mock
PUBLIC_GITHUB_API_BASE=http://127.0.0.1:8787 npm run dev
```

Then open <http://127.0.0.1:4321/admin/> and use any non-empty token (for example `mock-token`). The mock implements `/user`, repository metadata, the git tree, and file read/write/delete.

> **Warning:** the mock writes real files into this working copy and performs no authentication. Use it only in a disposable checkout. Never run it against a repository you care about.

Do not set `PUBLIC_GITHUB_API_BASE` for production builds; the default is `https://api.github.com`.

---

## 3. Content model

### Essays

`content/posts/<slug>.md`:

```yaml
---
title: "Example Article"
subtitle: ""
slug: "example-article"
language: "en"            # en | zh | ja
excerpt: "Short description"
createdAt: "2024-03-12"   # manually entered, independent of publication
publishedAt: "2026-11-28"
updatedAt: "2026-11-28"   # managed by the CMS
status: "published"       # published only in the repository
tags: ["History"]
collections: ["research-notes"]
featuredImage: "/uploads/2026/11/cover.webp"
visibility: "public"      # public | unlisted
---
Markdown body…
```

- Publication URLs are derived from **publishedAt**, not from the commit date.
- GitHub Actions sets `TZ=Asia/Hong_Kong` so a date-only `publishedAt` is evaluated as a calendar date in the author's timezone rather than the runner's UTC clock. Change `TZ` in `.github/workflows/deploy.yml` if you publish from a different timezone.
- Creation and publication dates are independent and are entered manually in the CMS. Nothing is pre-filled.
- `updatedAt` is set when the CMS publishes a revision.
- Markdown supports headings, lists, tables, block quotes, links, images, code, footnotes, and `$…$` / `$$…$$` KaTeX formulas.
- The public renderer disables raw HTML, sanitises link schemes, and highlights code at build time.

### Tags and collections

- `content/tags.json` is a shared registry of tag names.
- `content/collections.json` defines collections and an optional manual `order` of post slugs.
- Membership lives in each post's front matter. Renaming a tag through the CMS updates every affected post and commits each change separately.

### Pages and resources

- `content/site.json` also carries per-language site titles and display names (for example 徐文軒的博客 / 徐文軒のブログ), used in the header, footer, `<title>`, and structured data.
- `content/home/<lang>.json` — hero, portrait, About (Markdown), interests, featured posts/collections/resources, section order.
- `content/cv/<lang>.json` — freely structured sections plus an optional PDF attachment.
- `content/resources/<lang>.json` — categories and entries. Each language is edited independently.

### Media

Uploaded files live under `public/uploads/YYYY/MM/` and are served from `/uploads/…`. Images are resized (max 2400 px) and recompressed in the browser when useful. SVG files are sanitised before upload. Limits: images 12 MB, PDFs 25 MB. Executables are rejected.

---

## 4. Administration

Open <https://www.wenxuanxu.uk/admin/>.

1. Create a **fine-grained personal access token** at <https://github.com/settings/personal-access-tokens/new>.
2. Repository access: **Only select repositories** → `WenxuanXu-source.github.io`.
3. Repository permissions: **Contents → Read and write**. Nothing else is required.
4. Paste the token into the login form. It is validated against `/user` and the repository before being stored.

Security model and limits:

- The token is kept in **sessionStorage only** for the current tab. It is cleared on logout and when the tab closes. It is never written to localStorage, source code, or any configuration file.
- After authentication the full token is never displayed again.
- GitHub Pages has no server-side authentication. This CMS is a **trusted personal tool**, not a conventional server-authenticated system.
- API calls are restricted by a Content-Security-Policy on `/admin`; rendering uses React text nodes, not injected article HTML.
- The administration interface is in English; the public site is multilingual.

### Drafts and scheduling

- **Drafts** are stored in **IndexedDB** in the current browser. They are never committed to the public repository.
- **Scheduled** pieces are also local drafts with a future intended date. A browser-only timer cannot publish while the browser is closed, and GitHub Pages has no scheduler that can read browser storage. The CMS therefore states this limitation plainly: when the date arrives, open the draft and press **Publish**.
- Publishing commits the file to `main`. GitHub Actions rebuilds and deploys automatically.
- **Unpublish** removes the public file and keeps a local draft. **Delete** removes the file and keeps a local backup (for published pieces). Git history remains the authoritative version history.
- Clearing site data will remove local drafts. Do not rely on a single browser as the only copy of unpublished writing.

### Media and editors

- The article editor offers **Markdown** (CodeMirror) and **Visual** (TipTap) modes.
- Mode conversion is round-trip safe for headings, lists, links, images, code, tables, formulas, and footnote definitions. The editor compares structural inventories before and after conversion and warns if anything was dropped, offering to restore the previous Markdown.
- The preview uses the same Markdown renderer, typography, table and code styles as the public page.

---

## 5. Reading, search and feeds

Everything below is static and browser-local: no service reads, stores, or reports what a visitor reads.

- **Reader controls** (every essay): reading-progress bar, type scale, line measure, and a `§` permalink on each heading that copies the anchor link. Preferences persist in `localStorage` per browser and apply before first paint.
- **Table of contents** highlights the section you are in; footnote markers preview their note on hover or focus.
- **Command palette** — press `/`, `⌘K` or `Ctrl+K`. Typing `>` switches to command mode for actions (theme, sections, archive, timeline, network, notes, copy link, scroll to top, admin). Search and commands share one keyboard model: `↑`/`↓`, `Enter`, `Esc`, `?` for the shortcut sheet.
- **Marginalia** — select text in an essay to highlight it in three tints or attach a private note. Marks live in `localStorage` under `wxb-marks:<slug>`, are re-anchored to the passage on the next visit, are never uploaded, and can be exported as Markdown.
- **Citation export** — each essay carries Chicago, MLA 9, GB/T 7714-2015 and BibTeX forms, plus a `.bib` download. The BibTeX key is derived from the author's surname, year and first title word, and falls back to a stable hash when a title is written entirely in Chinese characters.
- **Blog views** — the blog index, archive, timeline and network graph are four switchable views of the same corpus. The timeline is generated from the published essays themselves (counts, word totals, per-year and per-language distribution), and the network graph is a deterministic build-time force layout of essays, tags, collections and the links essays write to one another. Nothing about either view is hand-maintained.
- **Front-page constellation** is decorative: seeded and deterministic, drawn on canvas with a static SVG fallback, paused off-screen, silent under `prefers-reduced-motion`, and `aria-hidden`.
- **Search** is a static JSON index (`/search-index.json`) generated at build time. It covers published public essays, the three front pages, CV sections, and resource entries. Latin queries use token matching; Chinese and Japanese use substring matching, so no external tokenizer is required. Unlisted essays are excluded.
- **RSS** (`/rss.xml`) contains all published public essays, with per-item Dublin Core language tags.
- **Sitemap** is generated by `@astrojs/sitemap`; `/admin` and unlisted essays are excluded.
- **Analytics** is optional. Add a Cloudflare Web Analytics token in **Settings**. The beacon is only injected when a token exists, and the site works without it. Traffic figures stay in Cloudflare; the dashboard links to it rather than inventing numbers.
- **No comments** exist anywhere: no Disqus, Giscus, Utterances, GitHub Discussions, counters, or moderation tools.

---

## 6. Deployment

The workflow in `.github/workflows/deploy.yml` runs on every push to `main`:

1. `npm ci`
2. `npm run validate`
3. `npm run check`
4. `npm run build`
5. upload `dist/` and deploy to GitHub Pages

A failed validation, type check, or build stops deployment.

### One-time GitHub settings

The repository must be configured to deploy with GitHub Actions:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Custom domain:** `www.wenxuanxu.uk` (save; enable **Enforce HTTPS** once the certificate is ready).
3. DNS: `www` must point to `wenxuanxu-source.github.io` (CNAME). The apex `wenxuanxu.uk` should keep GitHub's Pages A records so it redirects to `www`.

`CNAME` exists both at the repository root and in `public/CNAME`, so the custom domain survives branch-based and artifact-based deployments. Do not change the canonical domain without updating `astro.config.mjs`, `robots.txt`, `BaseLayout.astro`, and the CNAME files.

> If Pages is still set to “Deploy from a branch”, the first Action run will fail at the deploy step with a Pages environment error. Change the source to **GitHub Actions** and re-run the workflow.

---

## 7. Validation rules

The CMS commits straight to `main`, so the pipeline must not take the whole site
offline because one listing went stale. `npm run validate` therefore separates
two kinds of finding.

It rejects, and stops the deploy:

- duplicate or malformed slugs;
- missing titles, invalid languages, invalid statuses or dates;
- any committed draft or scheduled essay (unpublished content must stay in IndexedDB);
- future-dated “published” content;
- resources without an `http(s)` URL;
- duplicate tag URL slugs and duplicate collection, section or resource IDs.

It warns, and still deploys:

- a front page or collection that still names a deleted essay;
- a missing local image, PDF or default cover;
- an unregistered tag or an empty body.

Stale listings cost one card on one page; a blocked deploy costs the entire site.
Deleting, unpublishing or renaming an essay through the CMS now prunes the front
page and collection listings in the same operation, so the warning path should be
rare — and when it does appear, the front page and collections editors can clear
it.

---

## 8. Known limitations

- Client-side token authentication is not equivalent to server-side authentication.
- Scheduled publication cannot happen automatically without additional infrastructure; the CMS explains the manual step instead of pretending otherwise.
- Drafts and local backups live in one browser's IndexedDB.
- The administration interface is English-only.
- Tag and collection titles are shared across interface languages.
- Visitor analytics figures are not imported into the CMS.
- Media optimisation happens in the browser; there is no server-side image pipeline.
- The default portrait is a clearly labelled typographic placeholder; no personal photograph or academic credential has been invented.

---

## 9. Administrator guide

A concise guide in Traditional Chinese: [`docs/admin-guide.md`](docs/admin-guide.md).
