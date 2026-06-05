/**
 * richTextConverter.ts
 *
 * Converts between Contentful Rich Text document format and HTML strings
 * suitable for use with a contentEditable div.
 *
 * Contentful Rich Text spec:
 *   https://www.contentful.com/developers/docs/concepts/rich-text/
 */

// ─── Rich Text → HTML ────────────────────────────────────────────────────────

export function richTextToHtml(doc: any): string {
  if (!doc || doc.nodeType !== 'document') return '';
  return renderNodes(doc.content || []);
}

function renderNodes(nodes: any[]): string {
  return nodes.map(renderNode).join('');
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderNode(node: any): string {
  if (!node) return '';

  // Text leaf node
  if (node.nodeType === 'text') {
    let t = escHtml(node.value ?? '');
    const marks: any[] = node.marks ?? [];
    // Apply marks innermost-first (order matters for nesting)
    for (const mark of marks) {
      switch (mark.type) {
        case 'bold':      t = `<b>${t}</b>`; break;
        case 'italic':    t = `<i>${t}</i>`; break;
        case 'underline': t = `<u>${t}</u>`; break;
        case 'code':      t = `<code>${t}</code>`; break;
        case 'superscript': t = `<sup>${t}</sup>`; break;
        case 'subscript':   t = `<sub>${t}</sub>`; break;
        default: break;
      }
    }
    return t;
  }

  const inner = renderNodes(node.content ?? []);

  switch (node.nodeType) {
    case 'document':         return inner;
    case 'paragraph':        return `<div>${inner || '<br>'}</div>`;
    case 'heading-1':        return `<h1>${inner}</h1>`;
    case 'heading-2':        return `<h2>${inner}</h2>`;
    case 'heading-3':        return `<h3>${inner}</h3>`;
    case 'heading-4':        return `<h4>${inner}</h4>`;
    case 'heading-5':        return `<h5>${inner}</h5>`;
    case 'heading-6':        return `<h6>${inner}</h6>`;
    case 'unordered-list':   return `<ul>${inner}</ul>`;
    case 'ordered-list':     return `<ol>${inner}</ol>`;
    case 'list-item':        return `<li>${inner}</li>`;
    case 'blockquote':       return `<blockquote>${inner}</blockquote>`;
    case 'hr':               return `<hr>`;
    case 'hyperlink':        return `<a href="${node.data?.uri ?? ''}">${inner}</a>`;
    case 'embedded-entry-inline': return inner; // unsupported, flatten
    default:                 return inner;
  }
}

// ─── HTML → Rich Text ─────────────────────────────────────────────────────────

/** Convert a contentEditable HTMLElement's current content to a Contentful Rich Text document. */
export function htmlToRichText(el: HTMLElement): any {
  const content: any[] = [];
  parseBlockChildren(el, content);

  // Always need at least one block
  if (content.length === 0) {
    content.push(makeParagraph([makeText('')]));
  }

  return {
    nodeType: 'document',
    data: {},
    content,
  };
}

/** Convert a plain string returned by the AI into a Rich Text document. */
export function plainTextToRichText(text: string): any {
  // Split on double newlines for paragraphs, single newlines within a para
  const paragraphs = text.split(/\n\n+/);
  const content = paragraphs.map(p => {
    const lines = p.split('\n');
    const inlineContent: any[] = [];
    lines.forEach((line, i) => {
      inlineContent.push(makeText(line));
      if (i < lines.length - 1) inlineContent.push(makeText('\n'));
    });
    return makeParagraph(inlineContent.length ? inlineContent : [makeText('')]);
  });

  return {
    nodeType: 'document',
    data: {},
    content: content.length ? content : [makeParagraph([makeText('')])],
  };
}

// ─── Block-level parser ───────────────────────────────────────────────────────

const BLOCK_TAGS = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'hr', 'pre', 'figure']);

function parseBlockChildren(parent: Node, out: any[]) {
  let inlineAccum: any[] = [];

  const flushInline = () => {
    if (inlineAccum.length > 0) {
      out.push(makeParagraph(inlineAccum));
      inlineAccum = [];
    }
  };

  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const v = (child as globalThis.Text).nodeValue ?? '';
      if (v.trim()) inlineAccum.push(makeText(v));
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const elem = child as HTMLElement;
      const tag = elem.tagName.toLowerCase();

      if (BLOCK_TAGS.has(tag)) {
        flushInline();

        if (tag === 'ul') {
          out.push(parseList(elem, 'unordered-list'));
        } else if (tag === 'ol') {
          out.push(parseList(elem, 'ordered-list'));
        } else if (tag === 'li') {
          // li outside a list wrapper — wrap inline children
          const c: any[] = [];
          parseInlineChildren(elem, c, []);
          out.push({ nodeType: 'list-item', data: {}, content: [makeParagraph(c.length ? c : [makeText('')])] });
        } else if (tag === 'blockquote') {
          const c: any[] = [];
          parseInlineChildren(elem, c, []);
          out.push({ nodeType: 'blockquote', data: {}, content: [makeParagraph(c.length ? c : [makeText('')])] });
        } else if (tag === 'hr') {
          out.push({ nodeType: 'hr', data: {}, content: [] });
        } else if (/^h[1-6]$/.test(tag)) {
          const level = tag[1];
          const c: any[] = [];
          parseInlineChildren(elem, c, []);
          out.push({ nodeType: `heading-${level}`, data: {}, content: c.length ? c : [makeText('')] });
        } else {
          // div / p → paragraph
          const c: any[] = [];
          parseInlineChildren(elem, c, []);
          // A completely empty div (just a <br>) represents an empty paragraph
          if (c.length === 0) c.push(makeText(''));
          out.push(makeParagraph(c));
        }
      } else {
        // Inline element at block level
        parseInlineChildren(elem, inlineAccum, getMarksForTag(tag));
      }
    }
  }

  flushInline();
}

// ─── List parser ─────────────────────────────────────────────────────────────

function parseList(el: HTMLElement, nodeType: 'unordered-list' | 'ordered-list'): any {
  const items: any[] = [];

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const elem = child as HTMLElement;
      const tag = elem.tagName.toLowerCase();

      if (tag === 'li') {
        const c: any[] = [];
        // li may contain nested lists or just inline content
        const hasNestedList = Array.from(elem.children).some(
          e => e.tagName.toLowerCase() === 'ul' || e.tagName.toLowerCase() === 'ol'
        );
        if (hasNestedList) {
          // Contentful doesn't support nested lists — flatten to inline
          parseInlineChildren(elem, c, []);
        } else {
          parseInlineChildren(elem, c, []);
        }
        items.push({
          nodeType: 'list-item',
          data: {},
          content: [makeParagraph(c.length ? c : [makeText('')])],
        });
      }
    }
  }

  return { nodeType, data: {}, content: items };
}

// ─── Inline parser ───────────────────────────────────────────────────────────

function parseInlineChildren(parent: Node, out: any[], marks: string[]) {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const v = (child as globalThis.Text).nodeValue ?? '';
      if (v) out.push(makeText(v, marks));
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const elem = child as HTMLElement;
      const tag = elem.tagName.toLowerCase();

      if (tag === 'br') {
        out.push(makeText('\n', marks));
        continue;
      }

      if (tag === 'a') {
        const href = elem.getAttribute('href') ?? '';
        const linkContent: any[] = [];
        parseInlineChildren(elem, linkContent, marks);
        out.push({
          nodeType: 'hyperlink',
          data: { uri: href },
          content: linkContent.length ? linkContent : [makeText(elem.textContent ?? '')],
        });
        continue;
      }

      const newMarks = [...marks, ...getMarksForTag(tag)];
      parseInlineChildren(elem, out, newMarks);
    }
  }
}

function getMarksForTag(tag: string): string[] {
  switch (tag) {
    case 'b': case 'strong': return ['bold'];
    case 'i': case 'em':     return ['italic'];
    case 'u':                return ['underline'];
    case 'code':             return ['code'];
    case 'sup':              return ['superscript'];
    case 'sub':              return ['subscript'];
    default:                 return [];
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeParagraph(content: any[]): any {
  return { nodeType: 'paragraph', data: {}, content };
}

function makeText(value: string, marks: string[] = []): any {
  return {
    nodeType: 'text',
    data:     {},
    value,
    marks: [...new Set(marks)].map(m => ({ type: m })),
  };
}
