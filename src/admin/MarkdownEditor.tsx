import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const highlight = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--accent-2)', fontWeight: '600' },
  { tag: tags.strong, color: 'var(--emphasis)', fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.link, color: 'var(--accent)' },
  { tag: tags.url, color: 'var(--faint)' },
  { tag: tags.monospace, color: 'var(--emphasis)' },
  { tag: tags.quote, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--accent)' },
  { tag: tags.comment, color: 'var(--faint)' },
]);

const theme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--text)', height: 'auto' },
  '.cm-content': { caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 1rem' },
  '.cm-gutters': { backgroundColor: 'var(--bg-2)', borderRight: '1px solid var(--line)' },
});

export interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export default function MarkdownEditor({ value, onChange }: MarkdownEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!host.current) return undefined;
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        drawSelection(),
        history(),
        markdown({ base: markdownLanguage }),
        syntaxHighlighting(highlight),
        EditorView.lineWrapping,
        placeholder('Write in Markdown…'),
        theme,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
        EditorView.contentAttributes.of({ spellcheck: 'true', 'aria-label': 'Markdown editor' }),
      ],
    });
    const instance = new EditorView({ state, parent: host.current });
    view.current = instance;
    return () => {
      instance.destroy();
      view.current = null;
    };
    // The editor is mounted once; external value updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const instance = view.current;
    if (!instance) return;
    if (instance.state.doc.toString() !== value) {
      instance.dispatch({ changes: { from: 0, to: instance.state.doc.length, insert: value } });
    }
  }, [value]);

  function insert(before: string, after = '', placeholder = 'text') {
    const instance = view.current;
    if (!instance) return;
    const { from, to } = instance.state.selection.main;
    const selected = instance.state.sliceDoc(from, to) || placeholder;
    instance.dispatch({
      changes: { from, to, insert: `${before}${selected}${after}` },
      selection: { anchor: from + before.length, head: from + before.length + selected.length },
    });
    instance.focus();
  }

  function prefix(prefixText: string) {
    const instance = view.current;
    if (!instance) return;
    const { from } = instance.state.selection.main;
    const line = instance.state.doc.lineAt(from);
    instance.dispatch({
      changes: { from: line.from, to: line.from, insert: prefixText },
      selection: { anchor: from + prefixText.length },
    });
    instance.focus();
  }

  function insertBlock(text: string) {
    const instance = view.current;
    if (!instance) return;
    const { from, to } = instance.state.selection.main;
    instance.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
    instance.focus();
  }

  function table() {
    insertBlock('\n| Column | Column | Column |\n| --- | --- | --- |\n| Text | Text | Text |\n\n');
  }

  return (
    <>
      <div className="editor-toolbar" role="toolbar" aria-label="Markdown formatting">
        <button type="button" title="Bold" onClick={() => insert('**', '**')}>B</button>
        <button type="button" title="Italic" onClick={() => insert('*', '*')}><em>I</em></button>
        <button type="button" title="Inline code" onClick={() => insert('`', '`', 'code')}>`</button>
        <button type="button" title="Heading" onClick={() => prefix('## ')}>H</button>
        <button type="button" title="Blockquote" onClick={() => prefix('> ')}>❝</button>
        <button type="button" title="Bullet list" onClick={() => prefix('- ')}>•</button>
        <button type="button" title="Numbered list" onClick={() => prefix('1. ')}>1.</button>
        <button type="button" title="Link" onClick={() => {
          const url = window.prompt('Link URL', 'https://');
          if (url) insert('[', `](${url})`, 'link text');
        }}>↗</button>
        <button type="button" title="Image" onClick={() => {
          const url = window.prompt('Image URL', '/uploads/');
          if (url) insert('![', `](${url})`, 'alt text');
        }}>▣</button>
        <button type="button" title="Math" onClick={() => insert('$', '$', 'x^2')}>ƒ</button>
        <button type="button" title="Footnote" onClick={() => insert('[^', ']', '1')}>†</button>
        <button type="button" title="Code block" onClick={() => insertBlock('\n```\ncode\n```\n\n')}>```</button>
        <button type="button" title="Table" onClick={table}>▦</button>
        <button type="button" title="Horizontal rule" onClick={() => insertBlock('\n\n---\n\n')}>—</button>
      </div>
      <div className="cm-host" ref={host} />
    </>
  );
}
