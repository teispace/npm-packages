import { getStyleObjectFromCSS } from 'lexical';
import { mathToOmml } from './math.js';
import { zip } from './zip.js';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** An image's bytes, ready for a Word document. */
export interface DocxImage {
  data: Uint8Array<ArrayBuffer>;
  type: 'png' | 'jpeg' | 'gif' | 'bmp';
  /** Its own size in pixels, for an `<img>` that gives none. */
  width: number;
  height: number;
}

export interface DocxWriteOptions {
  /** The document's title, in its properties. */
  title?: string;
  /** Its author, in its properties. */
  author?: string;
  /** Paper. Default `'a4'`. */
  page?: 'a4' | 'letter';
  /** The body font. Default `'Calibri'`. */
  font?: string;
}

/** Paper sizes in twips (1/1440 inch); margins are an inch. */
const PAGES = { a4: [11906, 16838], letter: [12240, 15840] } as const;
const MARGIN = 1440;
const INDENT = 720;

const escape = (text: string) =>
  text
    // Characters XML 1.0 cannot hold would make Word refuse the whole file.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

const NAMES: Record<string, string> = {
  black: '000000',
  white: 'FFFFFF',
  red: 'FF0000',
  green: '008000',
  blue: '0000FF',
  yellow: 'FFFF00',
  orange: 'FFA500',
  purple: '800080',
  gray: '808080',
  grey: '808080',
  silver: 'C0C0C0',
  maroon: '800000',
  navy: '000080',
  teal: '008080',
  olive: '808000',
  lime: '00FF00',
  aqua: '00FFFF',
  cyan: '00FFFF',
  fuchsia: 'FF00FF',
  magenta: 'FF00FF',
  pink: 'FFC0CB',
  brown: 'A52A2A',
};

/** A CSS colour as `RRGGBB`, laid over white where it is see-through; `null` if there is none. */
export function toHex(css: string): string | null {
  const value = css.trim().toLowerCase();
  if (NAMES[value]) return NAMES[value];
  const hex = /^#([0-9a-f]{3,8})$/.exec(value)?.[1];
  let parts: number[];
  if (hex) {
    const full = hex.length < 6 ? hex.replace(/./g, '$&$&') : hex;
    parts = [0, 2, 4, 6].map((i) => Number.parseInt(full.slice(i, i + 2) || 'ff', 16));
    parts[3] = (parts[3] as number) / 255;
  } else {
    const found = /^rgba?\(([^)]+)\)$/.exec(value)?.[1];
    if (!found) return null;
    parts = found
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map((part, i) => Number.parseFloat(part) * (part.endsWith('%') ? (i < 3 ? 2.55 : 0.01) : 1));
  }
  const [r, g, b, a = 1] = parts;
  if ([r, g, b, a].some((n) => n === undefined || Number.isNaN(n)) || a === 0) return null;
  return [r, g, b]
    .map((n) => Math.round((n as number) * a + 255 * (1 - a)))
    .map((n) => Math.min(255, Math.max(0, n)).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** A CSS length in twips; `null` for one that depends on something else. */
function twips(css: string): number | null {
  const found = /^(-?[\d.]+)(px|pt|em|rem|in|cm|mm)?$/.exec(css.trim());
  if (!found) return null;
  const unit = { px: 15, pt: 20, em: 240, rem: 240, in: 1440, cm: 567, mm: 56.7 }[found[2] ?? 'px'];
  return Math.round(Number(found[1]) * (unit as number));
}

/** Run formatting, by the element that sets it. */
interface Run {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: boolean;
  vert?: 'superscript' | 'subscript';
  mark?: boolean;
  color?: string;
  shade?: string;
  size?: number;
  font?: string;
  rtl?: boolean;
  pre?: boolean;
  deleted?: boolean;
}

/** What the blocks inside a container have in common. */
interface Block {
  style?: string;
  /** Twips from the edge. */
  indent: number;
  /** A coloured box: a rule at the side and a tint behind. */
  box?: { line: string; fill: string };
  list?: { num: number; level: number };
  rtl?: boolean;
  align?: string;
  /** The width there is, in twips. */
  width: number;
  run: Run;
}

const BLOCK =
  /^(address|article|aside|blockquote|body|center|details|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|iframe|li|main|nav|ol|p|pre|section|summary|table|ul)$/;
const SKIP =
  /^(script|style|template|noscript|svg|button|select|textarea|object|embed|head|title)$/;

const BOXES: Record<string, { line: string; fill: string }> = {
  note: { line: '2563EB', fill: 'EFF6FF' },
  info: { line: '2563EB', fill: 'EFF6FF' },
  tip: { line: '16A34A', fill: 'F0FDF4' },
  success: { line: '16A34A', fill: 'F0FDF4' },
  important: { line: '7C3AED', fill: 'F5F3FF' },
  warning: { line: 'D97706', fill: 'FFFBEB' },
  caution: { line: 'DC2626', fill: 'FEF2F2' },
  danger: { line: 'DC2626', fill: 'FEF2F2' },
  yellow: { line: 'EAB308', fill: 'FEF9C3' },
  pink: { line: 'EC4899', fill: 'FCE7F3' },
  green: { line: '22C55E', fill: 'DCFCE7' },
  blue: { line: '3B82F6', fill: 'DBEAFE' },
  purple: { line: 'A855F7', fill: 'F3E8FF' },
};
const PLAIN_BOX = { line: '9CA3AF', fill: 'F3F4F6' };

const tag = (node: Node) => (node as Element).localName?.toLowerCase() ?? '';
/**
 * An element's own style, from the attribute's text: under a strict
 * `style-src`, `el.style` reads empty.
 */
const css = (el: Element): Record<string, string | undefined> =>
  getStyleObjectFromCSS(el.getAttribute('style') ?? '');
const isElement = (node: Node): node is HTMLElement => node.nodeType === 1;
const on = (name: string, value: unknown) => (value ? `<w:${name}/>` : '');

/** The image sources HTML refers to, once each. */
export function imageSources(root: ParentNode): string[] {
  const found = Array.from(root.querySelectorAll('img[src]'), (img) => img.getAttribute('src'));
  return [...new Set(found as string[])];
}

/** Writes one document: the parts that refer to each other are collected as it goes. */
class Writer {
  readonly #images: ReadonlyMap<string, DocxImage>;
  readonly #media = new Map<string, { id: string; path: string; image: DocxImage }>();
  readonly #links = new Map<string, string>();
  readonly #numbers: string[] = [];
  readonly #bookmarks = new Map<string, number>();
  readonly #options: DocxWriteOptions;
  #id = 0;

  constructor(images: ReadonlyMap<string, DocxImage>, options: DocxWriteOptions) {
    this.#images = images;
    this.#options = options;
  }

  files(root: ParentNode): Map<string, string | Uint8Array<ArrayBuffer>> {
    const [width, height] = PAGES[this.#options.page ?? 'a4'];
    // Links to headings need their targets known before the first link is written.
    for (const el of Array.from(root.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]')))
      if (!this.#bookmarks.has(el.id)) this.#bookmarks.set(el.id, this.#bookmarks.size + 1);
    const body = this.#blocks(root, { indent: 0, width: width - 2 * MARGIN, run: {} });
    const now = new Date().toISOString().replace(/\.\d+/, '');
    const { title = '', author = '' } = this.#options;
    const media = [...this.#media.values()];
    const types = [...new Set(media.map(({ image }) => image.type))];
    const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const rel = (id: string, type: string, target: string, external = false) =>
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${escape(target)}"${external ? ' TargetMode="External"' : ''}/>`;
    const relationships = (inner: string) =>
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`;
    return new Map<string, string | Uint8Array<ArrayBuffer>>([
      [
        '[Content_Types].xml',
        `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.map((type) => `<Default Extension="${type}" ContentType="image/${type}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="${DOCX_TYPE}.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      ],
      [
        '_rels/.rels',
        relationships(
          `${rel('rId1', 'officeDocument', 'word/document.xml')}<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`,
        ),
      ],
      [
        'word/document.xml',
        `${XML}<w:document ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"><w:body>${body}<w:sectPr><w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      ],
      [
        'word/_rels/document.xml.rels',
        relationships(
          rel('rIdStyles', 'styles', 'styles.xml') +
            rel('rIdNumbering', 'numbering', 'numbering.xml') +
            media.map(({ id, path }) => rel(id, 'image', path)).join('') +
            [...this.#links].map(([url, id]) => rel(id, 'hyperlink', url, true)).join(''),
        ),
      ],
      ['word/styles.xml', styles(ns, this.#options.font ?? 'Calibri')],
      ['word/numbering.xml', numbering(ns, this.#numbers)],
      [
        'docProps/core.xml',
        `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escape(title)}</dc:title><dc:creator>${escape(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
      ],
      ...media.map(({ path, image }) => [`word/${path}`, image.data] as const),
    ]);
  }

  /** Blocks from a container's children; loose text between them becomes paragraphs. */
  #blocks(parent: Node, block: Block): string {
    let out = '';
    let loose: Node[] = [];
    const flush = () => {
      const inner = this.#inlines(loose, block.run);
      if (/<(w:t|w:tab|w:br|w:drawing|w:delText|w:ruby|m:oMath)[ >/]/.test(inner))
        out += this.#paragraph(inner, block);
      loose = [];
    };
    for (const node of Array.from(parent.childNodes)) {
      if (isElement(node) && SKIP.test(tag(node))) continue;
      const isBlock =
        isElement(node) &&
        (BLOCK.test(tag(node)) || (tag(node) === 'img' && !node.hasAttribute('data-inline')));
      if (!isBlock) {
        // White space between blocks is only how the HTML is laid out.
        if (loose.length > 0 || node.nodeType !== 3 || node.textContent?.trim()) loose.push(node);
        continue;
      }
      flush();
      out += this.#block(node, block);
    }
    flush();
    return out;
  }

  /** The alignment, direction and indent an element sets on what is in it. */
  #within(el: HTMLElement, block: Block): Block {
    const { 'text-align': textAlign, 'padding-inline-start': padding } = css(el);
    const next: Block = { ...block, run: { ...block.run, ...this.#format(el) } };
    const dir = el.getAttribute('dir');
    if (dir === 'rtl' || dir === 'ltr') next.rtl = next.run.rtl = dir === 'rtl';
    if (textAlign) next.align = textAlign;
    next.indent += twips(padding || '0') ?? 0;
    return next;
  }

  #block(el: HTMLElement, outer: Block): string {
    const name = tag(el);
    const block = this.#within(el, outer);
    if (/^h[1-6]$/.test(name)) return this.#heading(el, { ...block, style: `Heading${name[1]}` });
    if (el.hasAttribute('data-tei-equation')) return this.#equation(el, block);
    if (el.hasAttribute('data-tei-columns')) return this.#columns(el, block);
    if (el.hasAttribute('data-tei-callout') || el.hasAttribute('data-tei-sticky')) {
      const kind = el.getAttribute('data-tei-callout') ?? el.getAttribute('data-tei-sticky') ?? '';
      return this.#blocks(el, {
        ...block,
        indent: block.indent + 240,
        width: block.width - 240,
        box: BOXES[kind] ?? PLAIN_BOX,
      });
    }
    switch (name) {
      case 'hr':
        return el.hasAttribute('data-tei-page-break')
          ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
          : this.#paragraph('', { ...block, style: 'HorizontalLine' });
      case 'ul':
      case 'ol':
        return this.#list(el, block);
      case 'blockquote':
        return this.#blocks(el, { ...block, style: 'Quote', indent: block.indent + INDENT });
      case 'pre':
        return this.#paragraph(
          this.#inlines(Array.from(el.childNodes), { ...block.run, pre: true, code: false }),
          { ...block, style: 'Code' },
        );
      case 'table':
        return this.#table(el, block);
      case 'img':
        return this.#paragraph(this.#image(el, block.width), block);
      case 'figcaption':
        return this.#blocks(el, { ...block, style: 'Caption' });
      case 'summary':
        return this.#blocks(el, { ...block, run: { ...block.run, b: true } });
      case 'iframe': {
        const url = el.getAttribute('src') ?? '';
        const text = this.#text(el.getAttribute('title') || url, { ...block.run, link: true });
        return url ? this.#paragraph(this.#link(url, text), block) : '';
      }
      case 'p': {
        // A paragraph holds no blocks, and an empty one is a blank line.
        const inner = this.#inlines(Array.from(el.childNodes), block.run);
        return this.#paragraph(inner, block);
      }
      default:
        return this.#blocks(el, block);
    }
  }

  #heading(el: HTMLElement, block: Block): string {
    const inner = this.#inlines(Array.from(el.childNodes), block.run);
    const id = this.#bookmarks.get(el.id);
    return this.#paragraph(
      id
        ? `<w:bookmarkStart w:id="${id}" w:name="_tei${id}"/>${inner}<w:bookmarkEnd w:id="${id}"/>`
        : inner,
      block,
    );
  }

  #paragraph(inner: string, block: Block): string {
    const { box, list, rtl, align = '' } = block;
    // Word's "left" is where a line starts, so right-to-left text swaps the two.
    const start = align === 'start' || align === (rtl ? 'right' : 'left');
    const end = align === 'end' || align === (rtl ? 'left' : 'right');
    const jc =
      { center: 'center', justify: 'both' }[align] ?? (end ? 'right' : start ? 'left' : '');
    const props =
      (block.style ? `<w:pStyle w:val="${block.style}"/>` : '') +
      (list
        ? `<w:numPr><w:ilvl w:val="${list.level}"/><w:numId w:val="${list.num}"/></w:numPr>`
        : '') +
      (box
        ? `<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${box.line}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${box.fill}"/>`
        : '') +
      on('bidi', rtl) +
      // A list's own indent comes from its level.
      (block.indent > 0 && !list ? `<w:ind w:left="${block.indent}"/>` : '') +
      (jc ? `<w:jc w:val="${jc}"/>` : '');
    return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${inner}</w:p>`;
  }

  #list(el: HTMLElement, block: Block): string {
    const ordered = tag(el) === 'ol';
    const level = Math.min(8, block.list ? block.list.level + 1 : 0);
    // Each numbered list counts for itself; bullets can all share one.
    let num = 1;
    if (ordered) {
      const start = Number.parseInt(el.getAttribute('start') ?? '1', 10) || 1;
      num = this.#numbers.length + 2;
      this.#numbers.push(
        `<w:num w:numId="${num}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="${level}"><w:startOverride w:val="${Math.max(0, start)}"/></w:lvlOverride></w:num>`,
      );
    }
    let out = '';
    for (const item of Array.from(el.children) as HTMLElement[]) {
      if (tag(item) !== 'li') {
        out += this.#block(item, { ...block, list: { num, level } });
        continue;
      }
      const inside = this.#within(item, block);
      const box = item.querySelector<HTMLInputElement>(':scope > input[type="checkbox"]');
      const at = { ...inside, style: 'ListParagraph', list: { num, level } };
      const indent = INDENT * (level + 1);
      let first = true;
      let loose: Node[] = [];
      const flush = () => {
        const inner = this.#inlines(loose, inside.run);
        loose = [];
        if (!inner && !first) return;
        if (first && box) {
          out += this.#paragraph(checkbox(box.hasAttribute('checked')) + inner, {
            ...at,
            list: undefined,
            indent,
          });
        } else out += this.#paragraph(inner, first ? at : { ...at, list: undefined, indent });
        first = false;
      };
      for (const node of Array.from(item.childNodes)) {
        if (node === box || (isElement(node) && SKIP.test(tag(node)))) continue;
        if (!isElement(node) || !BLOCK.test(tag(node))) loose.push(node);
        else if (tag(node) === 'p' && loose.length === 0) {
          loose = Array.from(node.childNodes);
          flush();
        } else {
          // A list that only wraps a deeper one has no line of its own.
          const nested = /^[uo]l$/.test(tag(node));
          if (loose.length > 0 || (first && !nested)) flush();
          first = false;
          out += this.#block(
            node,
            nested ? { ...inside, list: { num, level } } : { ...inside, list: undefined, indent },
          );
        }
      }
      if (loose.length > 0 || first) flush();
    }
    return out;
  }

  #equation(el: HTMLElement, block?: Block): string {
    const math = el.querySelector('math');
    const inner = math
      ? `<m:oMath>${mathToOmml(math, escape)}</m:oMath>`
      : this.#text(el.getAttribute('data-tex') ?? el.textContent ?? '', { code: true });
    if (!block) return inner;
    return this.#paragraph(math ? `<m:oMathPara>${inner}</m:oMathPara>` : inner, {
      ...block,
      align: math ? undefined : 'center',
    });
  }

  /** Columns as a table without lines, the way Word lays blocks side by side. */
  #columns(el: HTMLElement, block: Block): string {
    const columns = Array.from(el.children) as HTMLElement[];
    const parts = (el.getAttribute('data-tei-columns') ?? '').split(/\s+/).map(Number.parseFloat);
    const shares = columns.map((_, i) => parts[i] || 1);
    const total = shares.reduce((a, b) => a + b, 0);
    const widths = shares.map((share) => Math.floor((block.width * share) / total));
    const cells = columns.map((column, i) => {
      const width = widths[i] as number;
      const inner = this.#cell(column, {
        ...block,
        indent: 0,
        list: undefined,
        width: width - 216,
      });
      return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;
    });
    return this.#grid(widths, `<w:tr>${cells.join('')}</w:tr>`, block, false);
  }

  /** A cell must end with a paragraph, or Word calls the file damaged. */
  #cell(el: Node, block: Block): string {
    const inner = this.#blocks(el, block);
    return inner.endsWith('</w:p>') ? inner : `${inner}<w:p/>`;
  }

  #grid(widths: number[], rows: string, block: Block, lines: boolean): string {
    const total = widths.reduce((a, b) => a + b, 0);
    return `<w:tbl><w:tblPr>${lines ? '<w:tblStyle w:val="TableGrid"/>' : ''}${on('bidiVisual', block.rtl)}<w:tblW w:w="${total}" w:type="dxa"/>${block.indent > 0 ? `<w:tblInd w:w="${block.indent}" w:type="dxa"/>` : ''}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>${
      // Two tables with nothing between them would become one.
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/></w:pPr></w:p>'
    }`;
  }

  #table(el: HTMLElement, block: Block): string {
    const rows = (Array.from(el.querySelectorAll('tr')) as HTMLElement[]).filter(
      (row) => row.closest('table') === el,
    );
    const span = (cell: Element, name: string) =>
      Math.min(1000, Math.max(1, Number.parseInt(cell.getAttribute(name) ?? '1', 10) || 1));
    /** Cells that reach down into the rows below, by column. */
    const open = new Map<number, { left: number; cols: number }>();
    const plan = rows.map((row) => {
      const cells: { at: number; cols: number; el: HTMLElement | null; down: boolean }[] = [];
      let at = 0;
      const covered = () => {
        for (let held = open.get(at); held; held = open.get(at)) {
          cells.push({ at, cols: held.cols, el: null, down: true });
          if (--held.left === 0) open.delete(at);
          at += held.cols;
        }
      };
      for (const cell of Array.from(row.children) as HTMLElement[]) {
        if (!/^t[dh]$/.test(tag(cell))) continue;
        covered();
        const cols = span(cell, 'colspan');
        const down = span(cell, 'rowspan');
        cells.push({ at, cols, el: cell, down: down > 1 });
        // Held back a row: this row's own walk is past this column already.
        if (down > 1) open.set(at, { left: down - 1, cols });
        at += cols;
      }
      covered();
      return { row, cells, size: at };
    });
    const count = Math.max(1, ...plan.map(({ size }) => size));
    const cols = Array.from(el.querySelectorAll<HTMLElement>(':scope > colgroup > col'), (col) =>
      twips(css(col).width || col.getAttribute('width') || ''),
    );
    const even = Math.floor(block.width / count);
    let widths = Array.from({ length: count }, (_, i) => cols[i] || even);
    const total = widths.reduce((a, b) => a + b, 0);
    // Wider than the page: every column gives way by the same share.
    if (total > block.width) widths = widths.map((w) => Math.floor((w * block.width) / total));
    const body = plan
      .filter(({ cells }) => cells.length > 0)
      .map(({ cells, size }, index) => {
        const own = cells.filter((cell) => cell.el);
        const header =
          index === 0 && own.length > 0 && own.every((c) => tag(c.el as Node) === 'th');
        const written = cells.map(({ at, cols: wide, el: cell, down }) => {
          const width = widths.slice(at, at + wide).reduce((a, b) => a + b, 0);
          const fill = cell && toHex(css(cell)['background-color'] ?? '');
          const vertical = { middle: 'center', bottom: 'bottom' }[
            (cell && css(cell)['vertical-align']) || ''
          ];
          const props = `<w:tcW w:w="${width}" w:type="dxa"/>${wide > 1 ? `<w:gridSpan w:val="${wide}"/>` : ''}${down ? (cell ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''}${fill || (cell && tag(cell) === 'th') ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill || 'F3F4F6'}"/>` : ''}${vertical ? `<w:vAlign w:val="${vertical}"/>` : ''}`;
          if (!cell) return `<w:tc><w:tcPr>${props}</w:tcPr><w:p/></w:tc>`;
          const inside = this.#within(cell, {
            ...block,
            style: undefined,
            box: undefined,
            list: undefined,
            indent: 0,
            width: width - 216,
          });
          if (tag(cell) === 'th') inside.run.b = true;
          return `<w:tc><w:tcPr>${props}</w:tcPr>${this.#cell(cell, inside)}</w:tc>`;
        });
        // A short row is filled out, so every column stays in line.
        if (size < count)
          written.push(
            ...widths
              .slice(size)
              .map((w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`),
          );
        return `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${written.join('')}</w:tr>`;
      });
    return body.length > 0 ? this.#grid(widths, body.join(''), block, true) : '';
  }

  /** The formatting an element adds: what it is, then its own style. */
  #format(el: HTMLElement): Run {
    const run: Run = {};
    switch (tag(el)) {
      case 'b':
      case 'strong':
        run.b = true;
        break;
      case 'i':
      case 'em':
      case 'cite':
        run.i = true;
        break;
      case 'u':
        run.u = true;
        break;
      case 's':
      case 'strike':
        run.strike = true;
        break;
      case 'sub':
        run.vert = 'subscript';
        break;
      case 'sup':
        run.vert = 'superscript';
        break;
      case 'code':
      case 'kbd':
      case 'samp':
        run.code = true;
        break;
      case 'mark':
        run.mark = true;
        break;
    }
    const style = css(el);
    if (/^(bold|[6-9]00)/.test(style['font-weight'] ?? '')) run.b = true;
    if (style['font-style'] === 'italic') run.i = true;
    const line = style['text-decoration-line'] ?? style['text-decoration'] ?? '';
    if (line.includes('underline')) run.u = true;
    if (line.includes('line-through')) run.strike = true;
    const color = toHex(style.color ?? '');
    if (color) run.color = color;
    // A block's background is its cell's or its box's, not its text's.
    const shade =
      BLOCK.test(tag(el)) || /^t[dh]$/.test(tag(el))
        ? null
        : toHex(style['background-color'] ?? '');
    if (shade) run.shade = shade;
    const size = twips(style['font-size'] ?? '');
    if (size && size > 0) run.size = Math.round(size / 10);
    const font = (style['font-family'] ?? '').split(',')[0]?.replace(/["']/g, '').trim();
    if (font && !/^(inherit|initial|unset|var\(|system-ui|ui-|-apple)/.test(font)) run.font = font;
    return run;
  }

  #props(run: Run): string {
    const font = run.font ?? '';
    // In the order the schema fixes; Word refuses some files that differ.
    const props =
      (run.link
        ? '<w:rStyle w:val="Hyperlink"/>'
        : run.code
          ? '<w:rStyle w:val="CodeText"/>'
          : '') +
      (font
        ? `<w:rFonts w:ascii="${escape(font)}" w:hAnsi="${escape(font)}" w:cs="${escape(font)}"/>`
        : '') +
      (run.b ? '<w:b/><w:bCs/>' : '') +
      (run.i ? '<w:i/><w:iCs/>' : '') +
      on('strike', run.strike) +
      (run.color ? `<w:color w:val="${run.color}"/>` : '') +
      (run.size ? `<w:sz w:val="${run.size}"/><w:szCs w:val="${run.size}"/>` : '') +
      (run.mark && !run.shade ? '<w:highlight w:val="yellow"/>' : '') +
      (run.u ? '<w:u w:val="single"/>' : '') +
      (run.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${run.shade}"/>` : '') +
      (run.vert ? `<w:vertAlign w:val="${run.vert}"/>` : '') +
      on('rtl', run.rtl);
    return props ? `<w:rPr>${props}</w:rPr>` : '';
  }

  #text(text: string, run: Run): string {
    const kept = run.pre ? text : text.replace(/[\n\r]+/g, ' ');
    const name = run.deleted ? 'delText' : 't';
    const inner = kept
      .split(/(\t|\r?\n)/)
      .filter(Boolean)
      .map((part) => {
        if (part === '\t') return '<w:tab/>';
        if (/^\r?\n$/.test(part)) return '<w:br/>';
        return `<w:${name} xml:space="preserve">${escape(part)}</w:${name}>`;
      })
      .join('');
    return inner && `<w:r>${this.#props(run)}${inner}</w:r>`;
  }

  #inlines(nodes: readonly Node[], run: Run): string {
    return nodes.map((node) => this.#inline(node, run)).join('');
  }

  #inline(node: Node, outer: Run): string {
    if (node.nodeType === 3) return this.#text(node.textContent ?? '', outer);
    if (!isElement(node) || SKIP.test(tag(node))) return '';
    const children = Array.from(node.childNodes);
    if (node.hasAttribute('data-tei-equation')) return this.#equation(node);
    const run = { ...outer, ...this.#format(node) };
    switch (tag(node)) {
      case 'br':
        return `<w:r>${this.#props(outer)}<w:br/></w:r>`;
      case 'img':
        return this.#image(node, PAGES[this.#options.page ?? 'a4'][0] - 2 * MARGIN);
      case 'a': {
        const url = node.getAttribute('href') ?? '';
        const linked = this.#inlines(children, { ...run, link: true });
        return url ? this.#link(url, linked) : this.#inlines(children, run);
      }
      case 'ruby':
        return this.#ruby(children, run);
      case 'ins':
      case 'del': {
        const deleted = tag(node) === 'del';
        if (!node.hasAttribute('data-tei-suggestion'))
          return this.#inlines(children, { ...run, [deleted ? 'strike' : 'u']: true });
        const time = Date.parse(node.getAttribute('datetime') ?? '') || 0;
        const date = new Date(time).toISOString().replace(/\.\d+/, '');
        const author = node.getAttribute('data-author-name') || node.getAttribute('data-author');
        return `<w:${tag(node)} w:id="${1000 + ++this.#id}" w:author="${escape(author ?? '')}" w:date="${date}">${this.#inlines(children, { ...run, deleted })}</w:${tag(node)}>`;
      }
      default:
        return this.#inlines(children, run);
    }
  }

  #ruby(children: Node[], run: Run): string {
    const isNote = (node: Node) => /^r(t|p|tc)$/.test(tag(node));
    const note = children
      .filter((node) => tag(node) === 'rt')
      .map((node) => node.textContent)
      .join('');
    const base = this.#inlines(
      children.filter((node) => !isNote(node)),
      run,
    );
    if (!note) return base;
    return `<w:r><w:ruby><w:rubyPr><w:rubyAlign w:val="distributeSpace"/><w:hps w:val="11"/><w:hpsRaise w:val="20"/><w:hpsBaseText w:val="22"/><w:lid w:val="ja-JP"/></w:rubyPr><w:rt>${this.#text(note, { size: 11 })}</w:rt><w:rubyBase>${base}</w:rubyBase></w:ruby></w:r>`;
  }

  #link(url: string, inner: string): string {
    if (url.startsWith('#')) {
      let target = url.slice(1);
      try {
        target = decodeURIComponent(target);
      } catch {}
      const id = this.#bookmarks.get(target);
      return id ? `<w:hyperlink w:anchor="_tei${id}">${inner}</w:hyperlink>` : inner;
    }
    // Word opens what a link says: nothing that is not a plain address goes in.
    if (!/^(https?|mailto|tel|ftp):/i.test(url)) return inner;
    let id = this.#links.get(url);
    if (!id) {
      id = `rIdLink${this.#links.size + 1}`;
      this.#links.set(url, id);
    }
    return `<w:hyperlink r:id="${id}">${inner}</w:hyperlink>`;
  }

  #image(img: HTMLElement, available: number): string {
    const src = img.getAttribute('src') ?? '';
    const alt = img.getAttribute('alt') ?? '';
    const image = this.#images.get(src);
    // One that could not be read leaves its description behind.
    if (!image) return alt ? this.#text(`[${alt}]`, { i: true }) : '';
    let part = this.#media.get(src);
    if (!part) {
      const n = this.#media.size + 1;
      part = { id: `rIdImage${n}`, path: `media/image${n}.${image.type}`, image };
      this.#media.set(src, part);
    }
    const ratio = image.height / image.width || 1;
    const given = (name: string) => Number.parseFloat(img.getAttribute(name) ?? '') || 0;
    let width = given('width') || (given('height') ? given('height') / ratio : image.width) || 1;
    let height = given('height') || width * ratio;
    const max = available / 15;
    if (width > max) {
      height *= max / width;
      width = max;
    }
    const cx = Math.max(1, Math.round(width * 9525));
    const cy = Math.max(1, Math.round(height * 9525));
    const id = ++this.#id;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${escape(alt)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}" descr="${escape(alt)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${part.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** A checkbox people can click in Word. */
function checkbox(checked: boolean): string {
  const char = checked ? '☒' : '☐';
  return `<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="${checked ? 1 : 0}"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr><w:t>${char}</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t xml:space="preserve"> </w:t></w:r>`;
}

function numbering(ns: string, numbers: readonly string[]): string {
  const levels = (level: (i: number) => string) =>
    Array.from(
      { length: 9 },
      (_, i) =>
        `<w:lvl w:ilvl="${i}"><w:start w:val="1"/>${level(i)}<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${INDENT * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`,
    ).join('');
  const formats = ['decimal', 'lowerLetter', 'lowerRoman'];
  return `${XML}<w:numbering ${ns}><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels((i) => `<w:numFmt w:val="bullet"/><w:lvlText w:val="${['•', '◦', '▪'][i % 3]}"/>`)}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${levels((i) => `<w:numFmt w:val="${formats[i % 3]}"/><w:lvlText w:val="%${i + 1}."/>`)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${numbers.join('')}</w:numbering>`;
}

function styles(ns: string, font: string): string {
  const paragraph = (id: string, name: string, pPr: string, rPr = '', next = 'Normal') =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="${next}"/><w:qFormat/>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}</w:style>`;
  const mono = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>';
  const headings = [32, 28, 24, 22, 20, 20].map((size, i) =>
    paragraph(
      `Heading${i + 1}`,
      `heading ${i + 1}`,
      `<w:keepNext/><w:keepLines/><w:spacing w:before="${i < 2 ? 320 : 240}" w:after="80"/><w:outlineLvl w:val="${i}"/>`,
      `<w:b/><w:bCs/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
    ),
  );
  const name = escape(font);
  const lines = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(
    (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`,
  );
  return `${XML}<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${headings.join('')}${paragraph('Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="D1D5DB"/></w:pBdr>', '<w:i/><w:iCs/><w:color w:val="4B5563"/>')}${paragraph('Code', 'Code', '<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:spacing w:line="240" w:lineRule="auto"/>', `${mono}<w:sz w:val="20"/><w:szCs w:val="20"/>`, 'Code')}${paragraph('Caption', 'caption', '<w:jc w:val="center"/>', '<w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/>')}${paragraph('ListParagraph', 'List Paragraph', '<w:contextualSpacing/>', '', 'ListParagraph')}${paragraph('HorizontalLine', 'Horizontal Line', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr>')}<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style><w:style w:type="character" w:styleId="CodeText"><w:name w:val="Code Text"/><w:rPr>${mono}<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/></w:rPr></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders>${lines.join('')}</w:tblBorders></w:tblPr></w:style></w:styles>`;
}

/** The files of a .docx for HTML already parsed, before they are packed. */
export function docxFiles(
  root: ParentNode,
  images: ReadonlyMap<string, DocxImage>,
  options: DocxWriteOptions = {},
): Map<string, string | Uint8Array<ArrayBuffer>> {
  return new Writer(images, options).files(root);
}

/** HTML already parsed, as the bytes of a .docx. */
export function writeDocx(
  root: ParentNode,
  images: ReadonlyMap<string, DocxImage>,
  options: DocxWriteOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  return zip(docxFiles(root, images, options));
}
