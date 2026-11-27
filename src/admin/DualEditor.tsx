import { useEffect, useRef, useState } from 'react';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import MarkdownEditor from './MarkdownEditor';
import VisualEditor from './VisualEditor';
import { renderMarkdown } from '../lib/markdown';

const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  fence: '```',
  emDelimiter: '*',
  strongDelimiter: '**',
  linkStyle: 'inlined',
});
turndown.use(gfm);

turndown.addRule('mathBlock', {
  filter: (node) => (node.nodeName === 'DIV' || node.nodeName === 'P') && node.getAttribute('data-tex') !== null,
  replacement: (_content, node) => {
    const tex = node.getAttribute('data-tex') || '';
    return `\n\n$$\n${tex}\n$$\n\n`;
  },
});

turndown.addRule('mathInline', {
  filter: (node) => node.nodeName === 'SPAN' && node.getAttribute('data-tex') !== null,
  replacement: (_content, node) => `$${node.getAttribute('data-tex') || ''}$`,
});

turndown.addRule('footnoteRef', {
  filter: (node) => {
    if (node.nodeName !== 'A') return false;
    const href = node.getAttribute('href') || '';
    return /^#fn\d+/.test(href) && !/^#fnref/.test(href);
  },
  replacement: (_content, node) => {
    const href = node.getAttribute('href') || '';
    const id = href.replace(/^#fn/, '');
    return `[^${id}]`;
  },
});

interface FootnoteSplit {
  body: string;
  definitions: string;
}

export function extractFootnotes(markdown: string): FootnoteSplit {
  const lines = markdown.split('\n');
  const body: string[] = [];
  const definitions: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (/^\[\^[^\]]+\]:/.test(line)) {
      const block = [line];
      index += 1;
      while (index < lines.length) {
        const next = lines[index];
        const isIndented = /^( {2,}|\t)/.test(next);
        if (next.trim() === '') {
          const after = lines[index + 1] ?? '';
          if (/^( {2,}|\t)/.test(after)) {
            block.push(next);
            index += 1;
            continue;
          }
          break;
        }
        if (!isIndented) break;
        block.push(next);
        index += 1;
      }
      definitions.push(block.join('\n').trimEnd());
      continue;
    }
    body.push(line);
    index += 1;
  }
  return {
    body: body.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    definitions: definitions.join('\n\n'),
  };
}

interface Inventory {
  headings: number;
  links: number;
  images: number;
  fences: number;
  math: number;
  footnotes: number;
  tables: number;
}

function inventory(markdown: string): Inventory {
  return {
    headings: (markdown.match(/^#{1,6}\s+/gm) || []).length,
    links: (markdown.match(/(?<!!)\[[^\]]*\]\([^)]+\)/g) || []).length,
    images: (markdown.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length,
    fences: Math.floor((markdown.match(/^```/gm) || []).length / 2),
    math: (markdown.match(/(^|[^$])\$(?!\$)/g) || []).length,
    footnotes: (markdown.match(/\[\^[^\]]+\](?!:)/g) || []).length,
    tables: (markdown.match(/^\|.*\|$/gm) || []).length,
  };
}

function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('colgroup').forEach((element) => element.remove());
  const cleaned = doc.body.firstElementChild?.innerHTML ?? html;
  return turndown
    .turndown(cleaned)
    .replace(/\\\[\^([^\]]+)\\\]/g, '[^$1]')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface DualEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export default function DualEditor({ value, onChange }: DualEditorProps) {
  const [mode, setMode] = useState<'markdown' | 'visual'>('markdown');
  const [visualSeed, setVisualSeed] = useState('');
  const [visualKey, setVisualKey] = useState(0);
  const [visualDirty, setVisualDirty] = useState(false);
  const [definitions, setDefinitions] = useState('');
  const [originalMd, setOriginalMd] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const htmlRef = useRef('');
  const timer = useRef<number | null>(null);
  const latestValue = useRef(value);
  latestValue.current = value;

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  function buildMarkdown(html: string): { markdown: string; warnings: string[] } {
    const converted = htmlToMarkdown(html);
    const markdown = definitions ? `${converted}\n\n${definitions}\n` : `${converted}\n`;
    const before = inventory(originalMd);
    const after = inventory(markdown);
    const labels: Record<string, string> = {
      headings: 'headings',
      links: 'links',
      images: 'images',
      fences: 'code blocks',
      math: 'formulas',
      footnotes: 'footnote references',
      tables: 'table rows',
    };
    const issues = Object.keys(labels)
      .filter((key) => before[key as keyof Inventory] > after[key as keyof Inventory])
      .map((key) => `${labels[key]} (${before[key as keyof Inventory]} → ${after[key as keyof Inventory]})`);
    return { markdown, warnings: issues };
  }

  function enterVisual() {
    const split = extractFootnotes(value);
    setOriginalMd(value);
    setDefinitions(split.definitions);
    setVisualSeed(renderMarkdown(split.body).html);
    setVisualKey((key) => key + 1);
    setVisualDirty(false);
    setWarnings([]);
    htmlRef.current = '';
    setMode('visual');
  }

  function handleVisualChange(html: string) {
    htmlRef.current = html;
    setVisualDirty(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const { markdown, warnings: issues } = buildMarkdown(html);
      onChange(markdown);
      setWarnings(issues);
    }, 450);
  }

  function switchToMarkdown() {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (!visualDirty) {
      setMode('markdown');
      return;
    }
    const { markdown, warnings: issues } = buildMarkdown(htmlRef.current);
    onChange(markdown);
    setWarnings(issues);
    setMode('markdown');
  }

  function restoreOriginal() {
    onChange(originalMd);
    setWarnings([]);
    setVisualDirty(false);
    setMode('markdown');
  }

  return (
    <div>
      <div className="editor-bar">
        <div className="mode-switch" role="group" aria-label="Editing mode">
          <button type="button" className={mode === 'markdown' ? 'active' : ''} onClick={() => { if (mode === 'visual') switchToMarkdown(); }}>
            Markdown
          </button>
          <button type="button" className={mode === 'visual' ? 'active' : ''} onClick={() => { if (mode === 'markdown') enterVisual(); }}>
            Visual
          </button>
        </div>
        <span className="save-state">
          {mode === 'visual'
            ? 'Visual edits are converted back to Markdown automatically.'
            : 'Markdown is the source of truth. Formulas and footnotes are preserved.'}
        </span>
      </div>

      {mode === 'visual' && definitions && (
        <p className="field-hint" style={{ marginBottom: '0.6rem' }}>
          Footnote definitions are preserved automatically while you work visually. Edit their text in Markdown mode.
        </p>
      )}

      {mode === 'markdown' && warnings.length > 0 && (
        <div className="notice-inline" style={{ borderLeftColor: '#e0a458' }}>
          <div>
            <strong style={{ color: 'var(--emphasis)' }}>Mode conversion may have dropped:</strong>
            <ul className="warning-list">
              {warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          </div>
          <div className="actions">
            <button className="btn btn-sm btn-ghost" type="button" onClick={restoreOriginal}>Restore previous Markdown</button>
          </div>
        </div>
      )}

      <div className="editor-surface">
        {mode === 'markdown'
          ? <MarkdownEditor value={value} onChange={onChange} />
          : <VisualEditor key={visualKey} initialHtml={visualSeed} onChange={handleVisualChange} />}
      </div>
    </div>
  );
}
