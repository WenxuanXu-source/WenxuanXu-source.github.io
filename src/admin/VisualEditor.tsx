import { Node, EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Placeholder from '@tiptap/extension-placeholder';
import katex from 'katex';

function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (/^(https?:|mailto:)/i.test(url) || url.startsWith('/') || url.startsWith('#') || !/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    return url;
  }
  return null;
}

function renderTex(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, { throwOnError: false, strict: 'ignore', trust: false, displayMode: display });
  } catch {
    return tex;
  }
}

const InlineMath = Node.create({
  name: 'inlineMath',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      tex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-tex') || '',
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-tex]' }];
  },
  renderHTML({ node }) {
    return ['span', { 'data-tex': node.attrs.tex, class: 'math-inline' }, `$${node.attrs.tex}$`];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'math-inline';
      dom.setAttribute('data-tex', node.attrs.tex);
      const render = () => {
        dom.innerHTML = renderTex(node.attrs.tex, false);
      };
      render();
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'inlineMath') return false;
          if (updated.attrs.tex !== node.attrs.tex) {
            node = updated;
            dom.setAttribute('data-tex', node.attrs.tex);
            render();
          }
          return true;
        },
      };
    };
  },
});

const BlockMath = Node.create({
  name: 'blockMath',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      tex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-tex') || '',
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-tex]' }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-tex': node.attrs.tex, class: 'math-block' }, `$$${node.attrs.tex}$$`];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'math-block';
      dom.setAttribute('data-tex', node.attrs.tex);
      const render = () => {
        dom.innerHTML = renderTex(node.attrs.tex, true);
      };
      render();
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'blockMath') return false;
          if (updated.attrs.tex !== node.attrs.tex) {
            node = updated;
            dom.setAttribute('data-tex', node.attrs.tex);
            render();
          }
          return true;
        },
      };
    };
  },
});

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4] },
    link: {
      openOnClick: false,
      autolink: true,
      HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
    },
  }),
  Image.configure({ inline: false, allowBase64: false }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  Placeholder.configure({ placeholder: 'Write here. Use the toolbar for headings, tables, links, and mathematics.' }),
  InlineMath,
  BlockMath,
];

export interface VisualEditorProps {
  initialHtml: string;
  onChange: (html: string) => void;
}

export default function VisualEditor({ initialHtml, onChange }: VisualEditorProps) {
  const editor = useEditor({
    extensions,
    content: initialHtml,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: instance }) => onChange(instance.getHTML()),
    editorProps: {
      attributes: { class: 'tiptap', spellcheck: 'true', 'aria-label': 'Visual editor' },
    },
  });

  if (!editor) {
    return <div className="editor-empty">Loading visual editor…</div>;
  }

  const promptLink = () => {
    const previous = editor.getAttributes('link').href as string | undefined;
    const input = window.prompt('Link URL', previous || 'https://');
    if (input === null) return;
    if (!input.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    const url = safeUrl(input);
    if (!url) {
      window.alert('That link scheme is not allowed.');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  const insertImage = () => {
    const input = window.prompt('Image URL', '/uploads/');
    if (!input) return;
    const url = safeUrl(input);
    if (!url) {
      window.alert('That image URL is not allowed.');
      return;
    }
    editor.chain().focus().setImage({ src: url }).run();
  };

  const insertMath = (display: boolean) => {
    const tex = window.prompt(display ? 'Display formula (LaTeX)' : 'Inline formula (LaTeX)', display ? '\\sum_{i=1}^{n} i' : 'x^2');
    if (!tex) return;
    editor.chain().focus().insertContent({
      type: display ? 'blockMath' : 'inlineMath',
      attrs: { tex },
    }).run();
  };

  return (
    <>
      <div className="editor-toolbar" role="toolbar" aria-label="Visual formatting">
        <button type="button" title="Bold" onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
        <button type="button" title="Italic" onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></button>
        <button type="button" title="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></button>
        <button type="button" title="Strike" onClick={() => editor.chain().focus().toggleStrike().run()}>S</button>
        <button type="button" title="Heading 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
        <button type="button" title="Heading 3" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</button>
        <button type="button" title="Bullet list" onClick={() => editor.chain().focus().toggleBulletList().run()}>•</button>
        <button type="button" title="Numbered list" onClick={() => editor.chain().focus().toggleOrderedList().run()}>1.</button>
        <button type="button" title="Blockquote" onClick={() => editor.chain().focus().toggleBlockquote().run()}>❝</button>
        <button type="button" title="Code block" onClick={() => editor.chain().focus().toggleCodeBlock().run()}>```</button>
        <button type="button" title="Link" onClick={promptLink}>↗</button>
        <button type="button" title="Image" onClick={insertImage}>▣</button>
        <button type="button" title="Inline formula" onClick={() => insertMath(false)}>ƒ</button>
        <button type="button" title="Display formula" onClick={() => insertMath(true)}>∑</button>
        <button type="button" title="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}>—</button>
        <button type="button" title="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>▦</button>
        {editor.isActive('table') && (
          <>
            <button type="button" title="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>+R</button>
            <button type="button" title="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()}>+C</button>
            <button type="button" title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>−T</button>
          </>
        )}
        <button type="button" title="Undo" onClick={() => editor.chain().focus().undo().run()}>↺</button>
        <button type="button" title="Redo" onClick={() => editor.chain().focus().redo().run()}>↻</button>
      </div>
      <div className="tiptap-wrap">
        <EditorContent editor={editor} />
      </div>
    </>
  );
}
