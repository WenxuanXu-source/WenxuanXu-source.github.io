import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import hljs from 'highlight.js/lib/common';
import katex from 'katex';
import { slugify } from './url';

export interface Heading {
  level: number;
  text: string;
  id: string;
}

export interface RenderResult {
  html: string;
  headings: Heading[];
}

interface RenderEnv {
  [key: string]: unknown;
  headings?: Heading[];
}

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

md.options.highlight = (code: string, lang: string): string => {
  const language = (lang || '').trim().split(/\s+/)[0];
  let html: string;
  let cls = 'hljs';
  if (language && hljs.getLanguage(language)) {
    html = hljs.highlight(code, { language, ignoreIllegals: true }).value;
    cls += ` language-${language}`;
  } else {
    html = escapeHtml(code);
    cls += ' language-text';
  }
  return `<pre class="code-block" data-lang="${escapeHtml(language || 'text')}"><code class="${cls}">${html}</code></pre>`;
};

md.use(footnote);

function safeLink(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return /^(https?:|mailto:)/i.test(trimmed);
  }
  return true;
}

md.validateLink = safeLink;

const defaultLinkOpen = md.renderer.rules.link_open
  || ((tokens: any, idx: number, options: any, _env: any, self: any) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens: any, idx: number, options: any, env: any, self: any) => {
  const href = tokens[idx].attrGet('href') ?? '';
  if (/^https?:\/\//i.test(href)) {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};

const defaultImage = md.renderer.rules.image
  || ((tokens: any, idx: number, options: any, _env: any, self: any) => self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens: any, idx: number, options: any, env: any, self: any) => {
  tokens[idx].attrSet('loading', 'lazy');
  tokens[idx].attrSet('decoding', 'async');
  const alt = tokens[idx].content;
  if (!tokens[idx].attrGet('alt')) tokens[idx].attrSet('alt', alt);
  return defaultImage(tokens, idx, options, env, self);
};

function renderTex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });
  } catch {
    return md.utils.escapeHtml(tex);
  }
}

function mathInline(state: any, silent: boolean): boolean {
  const start = state.pos;
  const src: string = state.src;
  if (src.charCodeAt(start) !== 0x24) return false;
  if (src.charCodeAt(start + 1) === 0x24) return false;
  if (start > 0 && src.charCodeAt(start - 1) === 0x5c) return false;
  const max = state.posMax;
  let pos = start + 1;
  if (pos >= max) return false;
  const first = src.charCodeAt(pos);
  if (first === 0x20 || first === 0x0a || first === 0x09) return false;
  let found = -1;
  while (pos < max) {
    const ch = src.charCodeAt(pos);
    if (ch === 0x0a) return false;
    if (ch === 0x24) {
      const prev = src.charCodeAt(pos - 1);
      if (prev !== 0x5c && prev !== 0x20 && prev !== 0x09) {
        found = pos;
        break;
      }
    }
    pos += 1;
  }
  if (found < 0) return false;
  const tex = src.slice(start + 1, found);
  if (!tex.trim()) return false;
  if (!silent) {
    const token = state.push('math_inline', 'math', 0);
    token.markup = '$';
    token.content = tex;
  }
  state.pos = found + 1;
  return true;
}

function mathBlock(state: any, startLine: number, endLine: number, silent: boolean): boolean {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (pos + 2 > max) return false;
  if (state.src.slice(pos, pos + 2) !== '$$') return false;
  const firstLine = state.src.slice(pos + 2, max);
  let content = '';
  let lastLine = startLine;
  const inlineClose = firstLine.indexOf('$$');
  if (inlineClose >= 0) {
    if (firstLine.slice(inlineClose + 2).trim() !== '') return false;
    content = firstLine.slice(0, inlineClose);
    state.line = startLine + 1;
  } else {
    content = firstLine;
    let closed = false;
    for (let line = startLine + 1; line < endLine; line += 1) {
      const lineStart = state.bMarks[line] + state.tShift[line];
      const lineEnd = state.eMarks[line];
      const text = state.src.slice(lineStart, lineEnd);
      const close = text.indexOf('$$');
      if (close >= 0 && text.slice(close + 2).trim() === '') {
        content += `\n${text.slice(0, close)}`;
        lastLine = line;
        closed = true;
        break;
      }
      content += `\n${text}`;
    }
    if (!closed) return false;
    state.line = lastLine + 1;
  }
  if (!content.trim()) return false;
  if (!silent) {
    const token = state.push('math_block', 'math', 0);
    token.block = true;
    token.markup = '$$';
    token.content = content.trim();
    token.map = [startLine, state.line];
  }
  return true;
}

md.inline.ruler.after('escape', 'math_inline', mathInline);
md.block.ruler.before('fence', 'math_block', mathBlock, {
  alt: ['paragraph', 'reference', 'blockquote', 'list'],
});

md.renderer.rules.math_inline = (tokens: any, idx: number) => {
  const tex = tokens[idx].content;
  return `<span class="math-inline" data-tex="${md.utils.escapeHtml(tex)}">${renderTex(tex, false)}</span>`;
};

md.renderer.rules.math_block = (tokens: any, idx: number) => {
  const tex = tokens[idx].content;
  return `<div class="math-block" data-tex="${md.utils.escapeHtml(tex)}">${renderTex(tex, true)}</div>\n`;
};

md.core.ruler.push('heading_ids', (state: any) => {
  const env = state.env as RenderEnv;
  const headings: Heading[] = [];
  const used = new Map<string, number>();
  for (let i = 0; i < state.tokens.length; i += 1) {
    const token = state.tokens[i];
    if (token.type !== 'heading_open') continue;
    const inline = state.tokens[i + 1];
    if (!inline || inline.type !== 'inline') continue;
    const text = inline.content.replace(/[*_~`]/g, '').trim();
    let id = slugify(text) || `section-${i}`;
    const count = used.get(id) ?? 0;
    used.set(id, count + 1);
    if (count > 0) id = `${id}-${count + 1}`;
    token.attrSet('id', id);
    headings.push({ level: Number(token.tag.slice(1)), text, id });
  }
  env.headings = headings;
});

export function renderMarkdown(source: string, env: RenderEnv = {}): RenderResult {
  const activeEnv: RenderEnv = { headings: [], ...env };
  const html = md.render(source ?? '', activeEnv as any);
  return { html, headings: activeEnv.headings ?? [] };
}

export function renderMarkdownInline(source: string): string {
  return md.renderInline(source ?? '');
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”',
  };
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

export function markdownToText(source: string): string {
  if (!source) return '';
  const html = md.render(source, { headings: [] });
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

export function toExcerpt(source: string, length = 180): string {
  const cleaned = source
    .replace(/^\[\^[^\]]+\]:[^\n]*(?:\n[ \t]+[^\n]*)*/gm, ' ')
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ');
  const text = markdownToText(cleaned);
  if (text.length <= length) return text;
  return `${text.slice(0, length).trimEnd()}…`;
}
