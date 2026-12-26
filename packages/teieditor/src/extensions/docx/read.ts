import { uniqueIds } from '../table-of-contents/index.js';
import { ommlToTex } from './math.js';
import { type Archive, unzip } from './zip.js';

export interface DocxReadOptions {
  /** Where an image's file is kept; it resolves with its URL, or `null` to leave it out. */
  saveImage: (file: File) => Promise<string | null>;
  /** The most the file may unpack to, in bytes. */
  maxUnpacked: number;
  /** Parse XML into a document that does nothing. */
  parse: (xml: string) => Document;
  /** Keep tracked changes as suggestions. Otherwise they are read as accepted. */
  suggestions: boolean;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

// By local name throughout: files differ in the prefixes and, for strict
// OOXML, in the namespaces they use for the same elements.
const kids = (el: Element | undefined | null, name?: string): Element[] =>
  el ? Array.from(el.children).filter((kid) => !name || kid.localName === name) : [];
const kid = (el: Element | undefined | null, name: string): Element | undefined =>
  kids(el, name)[0];
const attr = (el: Element | undefined | null, name: string): string | null =>
  el ? (Array.from(el.attributes).find((a) => a.localName === name)?.value ?? null) : null;
const val = (el: Element | undefined | null, name: string): string | null =>
  attr(kid(el, name), 'val');
const inside = (el: Element, name: string): Element | undefined =>
  Array.from(el.getElementsByTagName('*')).find((found) => found.localName === name);
/** A switch such as `<w:b/>`: `undefined` when it is not mentioned. */
const flag = (el: Element | undefined, name: string): boolean | undefined => {
  const found = kid(el, name);
  return found && !/^(0|false|off|none)$/.test(attr(found, 'val') ?? '1');
};

interface Style {
  name: string;
  based: string | null;
  pPr?: Element;
  rPr?: Element;
}

interface Item {
  level: number;
  ordered: boolean;
  start: number;
  checked: boolean | null;
  html: string;
}

const IMAGES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

const HIGHLIGHTS: Record<string, string> = {
  black: '#000000',
  blue: '#0000ff',
  cyan: '#00ffff',
  green: '#00ff00',
  magenta: '#ff00ff',
  red: '#ff0000',
  darkBlue: '#000080',
  darkCyan: '#008080',
  darkGreen: '#008000',
  darkMagenta: '#800080',
  darkRed: '#800000',
  darkYellow: '#808000',
  darkGray: '#808080',
  lightGray: '#c0c0c0',
};

/** A .docx as HTML the editor's import understands. */
export async function readDocx(
  data: Uint8Array<ArrayBuffer>,
  options: DocxReadOptions,
): Promise<string> {
  const archive = unzip(data, options.maxUnpacked);
  const root = kids(await xml(archive, '_rels/.rels', options.parse)).find((rel) =>
    attr(rel, 'Type')?.endsWith('/officeDocument'),
  );
  const path = (attr(root, 'Target') ?? 'word/document.xml').replace(/^\//, '');
  const document = await xml(archive, path, options.parse);
  const body = kid(document, 'body');
  if (!body) throw new TypeError('teieditor: not a readable .docx file');
  const reader = new Reader(archive, path, options);
  return reader.read(body);
}

async function xml(
  archive: Archive,
  path: string,
  parse: DocxReadOptions['parse'],
): Promise<Element | null> {
  const data = await archive.read(path);
  if (!data) return null;
  const text = new TextDecoder(data[0] === 0xff ? 'utf-16le' : 'utf-8').decode(data);
  // No Office file has one, and entities in it can grow without end.
  if (text.includes('<!DOCTYPE')) throw new TypeError('teieditor: not a readable .docx file');
  const parsed = parse(text);
  if (parsed.getElementsByTagName('parsererror').length > 0)
    throw new TypeError('teieditor: not a readable .docx file');
  return parsed.documentElement;
}

class Reader {
  readonly #archive: Archive;
  readonly #folder: string;
  readonly #path: string;
  readonly #options: DocxReadOptions;
  readonly #styles = new Map<string, Style>();
  readonly #numbers = new Map<string, Element>();
  readonly #relations = new Map<string, { target: string; external: boolean }>();
  readonly #images = new Map<string, Promise<string | null>>();
  /** How far each numbered list has counted, by its id and level. */
  readonly #counts = new Map<string, number>();
  readonly #notes = new Map<string, Element>();
  readonly #cited: string[] = [];
  #size = 22;
  #font: string | null = null;
  /** Each heading's text, and the bookmarks links find it by. */
  readonly #headings: { text: string; names: string[] }[] = [];
  #heading = false;
  /** The complex field being read: its instruction, then its result. */
  #fields: { instruction: string; result: boolean; url: string | null }[] = [];
  #boxes: string[] = [];

  constructor(archive: Archive, path: string, options: DocxReadOptions) {
    this.#archive = archive;
    this.#path = path;
    this.#folder = path.replace(/[^/]*$/, '');
    this.#options = options;
  }

  #xml(path: string): Promise<Element | null> {
    return xml(this.#archive, path, this.#options.parse);
  }

  async read(body: Element): Promise<string> {
    const file = this.#path.slice(this.#folder.length);
    for (const rel of kids(await this.#xml(`${this.#folder}_rels/${file}.rels`)))
      this.#relations.set(attr(rel, 'Id') ?? '', {
        target: attr(rel, 'Target') ?? '',
        external: attr(rel, 'TargetMode') === 'External',
      });
    const styles = await this.#xml(`${this.#folder}styles.xml`);
    for (const style of kids(styles, 'style'))
      this.#styles.set(attr(style, 'styleId') ?? '', {
        name: val(style, 'name') ?? '',
        based: val(style, 'basedOn'),
        pPr: kid(style, 'pPr'),
        rPr: kid(style, 'rPr'),
      });
    const normal = kids(styles, 'style').find(
      (style) => attr(style, 'type') === 'paragraph' && attr(style, 'default') === '1',
    );
    const defaults = kid(kid(kid(styles, 'docDefaults'), 'rPrDefault'), 'rPr');
    const base = kid(normal, 'rPr');
    this.#size = Number(val(base, 'sz') ?? val(defaults, 'sz') ?? 20);
    this.#font = attr(kid(base, 'rFonts'), 'ascii') ?? attr(kid(defaults, 'rFonts'), 'ascii');
    const numbering = await this.#xml(`${this.#folder}numbering.xml`);
    const kinds = new Map(kids(numbering, 'abstractNum').map((n) => [attr(n, 'abstractNumId'), n]));
    for (const num of kids(numbering, 'num')) {
      const kind = kinds.get(val(num, 'abstractNumId'));
      if (kind) this.#numbers.set(attr(num, 'numId') ?? '', kind);
      for (const change of kids(num, 'lvlOverride')) {
        const start = val(change, 'startOverride');
        if (start !== null)
          this.#counts.set(`${attr(num, 'numId')}/${attr(change, 'ilvl')}`, Number(start) - 1);
      }
    }
    for (const type of ['footnote', 'endnote'])
      for (const note of kids(await this.#xml(`${this.#folder}${type}s.xml`), type))
        this.#notes.set(`${type}/${attr(note, 'id')}`, note);
    this.#usual(body);
    let html = await this.#blocks(body);
    if (this.#cited.length > 0) {
      let list = '';
      // A note can cite another; the list grows while it is written.
      for (let i = 0; i < this.#cited.length; i++) {
        const note = this.#notes.get(this.#cited[i] as string) as Element;
        list += `<li>${(await this.#blocks(note)).replace(/^<p[^>]*>([\s\S]*?)<\/p>/, '$1').trim()}</li>`;
      }
      html += `<hr><ol>${list}</ol>`;
    }
    return this.#anchors(html);
  }

  /** Links to a bookmark on a heading, as links to the id the heading gets here. */
  #anchors(html: string): string {
    const ids = uniqueIds(this.#headings.map(({ text }) => text));
    const targets = new Map(
      this.#headings.flatMap(({ names }, i) => names.map((name) => [escape(name), ids[i]])),
    );
    return html.replace(
      new RegExp(`<a href="${BOOKMARK}([^"]*)">([\\s\\S]*?)</a>`, 'g'),
      (_, name: string, inner: string) => {
        const id = targets.get(name);
        return id ? `<a href="#${escape(id)}">${inner}</a>` : inner;
      },
    );
  }

  /**
   * Many programs leave the styles alone and set the font and size on every
   * run. What most of the text says is then the document's own look, and
   * only what differs from it is worth keeping.
   */
  #usual(body: Element): void {
    const sizes = new Map<string, number>();
    const fonts = new Map<string, number>();
    let total = 0;
    const count = (map: Map<string, number>, key: string | null, by: number) => {
      if (key) map.set(key, (map.get(key) ?? 0) + by);
    };
    for (const run of Array.from(body.getElementsByTagName('*'))) {
      if (run.localName !== 'r') continue;
      const length = kids(run, 't').reduce((sum, t) => sum + (t.textContent?.length ?? 0), 0);
      const rPr = kid(run, 'rPr');
      total += length;
      count(sizes, val(rPr, 'sz'), length);
      count(fonts, attr(kid(rPr, 'rFonts'), 'ascii'), length);
    }
    for (const [size, length] of sizes) if (length * 2 > total) this.#size = Number(size);
    for (const [font, length] of fonts) if (length * 2 > total) this.#font = font;
  }

  async #blocks(parent: Element): Promise<string> {
    let out = '';
    let items: Item[] = [];
    let code: string[] = [];
    let quote = '';
    const flush = (keep?: 'list' | 'code' | 'quote') => {
      if (keep !== 'list' && items.length > 0) {
        out += lists(items);
        items = [];
      }
      if (keep !== 'code' && code.length > 0) {
        out += `<pre>${code.join('\n')}</pre>`;
        code = [];
      }
      if (keep !== 'quote' && quote) {
        out += `<blockquote>${quote}</blockquote>`;
        quote = '';
      }
    };
    for (const el of flatten(parent, this.#options.suggestions)) {
      if (el.localName === 'tbl') {
        flush();
        out += await this.#table(el);
        continue;
      }
      if (el.localName === 'oMathPara') {
        flush();
        out += equation(el, true);
        continue;
      }
      if (el.localName !== 'p') continue;
      const { pPr, chain, name } = this.#look(el);
      const pick = (what: string) =>
        [pPr, ...chain.map((s) => s.pPr)].map((p) => kid(p, what)).find(Boolean);
      const outline = Number(attr(pick('outlineLvl'), 'val') ?? 9);
      const named = /^heading (\d)/i.exec(name)?.[1];
      const level = named
        ? Number(named)
        : /^title$/i.test(name)
          ? 1
          : outline < 6
            ? outline + 1
            : 0;
      this.#heading = level > 0;
      if (/code|preformatted|macro text|source/i.test(name)) {
        flush('code');
        code.push(await this.#runs(el, null, true));
        continue;
      }
      if (flag(pPr, 'pageBreakBefore')) {
        flush();
        out += PAGE_BREAK;
      }
      // A custom style's own bold or colour is how its text looks.
      const inherited =
        level > 0 || /^(normal|quote|intense quote|list|body text|caption|toc)/i.test(name)
          ? null
          : (chain.find((s) => s.rPr)?.rPr ?? null);
      const boxes = this.#boxes;
      this.#boxes = [];
      const inner = await this.#runs(el, inherited);
      const after = this.#boxes.join('');
      this.#boxes = boxes;
      const checkbox = Array.from(el.getElementsByTagName('*')).find(
        (found) => found.localName === 'checkbox',
      );
      const numPr = pick('numPr');
      const id = val(numPr, 'numId') ?? '0';
      const kind = this.#numbers.get(id);
      if (level === 0 && (checkbox || (kind && id !== '0'))) {
        flush('list');
        const depth = Math.min(8, Number(val(numPr, 'ilvl') ?? 0));
        const format = val(
          kids(kind, 'lvl').find((l) => attr(l, 'ilvl') === String(depth)),
          'numFmt',
        );
        const ordered = !checkbox && !!format && !/^(bullet|none)$/.test(format);
        const key = `${id}/${depth}`;
        const count = (this.#counts.get(key) ?? 0) + 1;
        if (ordered) {
          this.#counts.set(key, count);
          for (let i = depth + 1; i < 9; i++) this.#counts.delete(`${id}/${i}`);
        }
        const state = kid(checkbox, 'checked');
        items.push({
          level: depth,
          ordered,
          start: count,
          checked: checkbox ? !!state && attr(state, 'val') !== '0' : null,
          html: (checkbox ? inner.replace(/^((?:<[^>]+>)*)[☐☒☑✓]\s*/u, '$1') : inner) + after,
        });
        continue;
      }
      if (level > 0)
        this.#headings.push({
          text: inner
            .replace(/<[^>]+>/g, '')
            .replace(/&(amp|lt|gt|quot);/g, (_, c: string) => ENTITIES[c] ?? ''),
          names: kids(el, 'bookmarkStart').map((mark) => attr(mark, 'name') ?? ''),
        });
      const attrs = this.#attributes(pick, level);
      const tag = level > 0 ? `h${level}` : 'p';
      let html = '';
      // Page breaks sit inside paragraphs in Word, and between blocks here.
      const pieces = inner.split(PAGE_BREAK);
      pieces.forEach((piece, i) => {
        if (i > 0) html += PAGE_BREAK;
        if (piece || pieces.length === 1) html += `<${tag}${attrs}>${piece}</${tag}>`;
      });
      const border = pick('pBdr');
      if (!inner && (kid(border, 'bottom') || kid(border, 'top'))) html = '<hr>';
      // The sliver Word needs after a table is not a blank line of the text.
      else if (!inner && attr(pick('spacing'), 'lineRule') === 'exact') html = '';
      if (inner && /quote/i.test(name)) {
        flush('quote');
        quote += html + after;
      } else {
        flush();
        out += html + after;
      }
    }
    flush();
    return out;
  }

  /** A paragraph's own properties, and its styles from the nearest out. */
  #look(el: Element): { pPr?: Element; chain: Style[]; name: string } {
    const pPr = kid(el, 'pPr');
    const chain = this.#chain(val(pPr, 'pStyle'));
    // A style made from Word's own ("My heading" on "heading 2") acts like it.
    const known = chain.find((s) => /^(heading \d|title$|.*quote|.*code|html pre)/i.test(s.name));
    return { pPr, chain, name: (known ?? chain[0])?.name ?? '' };
  }

  #chain(id: string | null): Style[] {
    const chain: Style[] = [];
    for (let next = id; next && chain.length < 12; ) {
      const style = this.#styles.get(next);
      if (!style) break;
      chain.push(style);
      next = style.based;
    }
    return chain;
  }

  #attributes(pick: (what: string) => Element | undefined, level: number): string {
    const rtl = pick('bidi') && !/^(0|false)$/.test(attr(pick('bidi'), 'val') ?? '1');
    const jc = attr(pick('jc'), 'val') ?? '';
    const css: string[] = [];
    if (jc === 'center') css.push('text-align: center');
    else if (/^(both|distribute)$/.test(jc)) css.push('text-align: justify');
    else if (/^(right|end)$/.test(jc)) css.push(`text-align: ${rtl ? 'left' : 'right'}`);
    const ind = pick('ind');
    const left = Number(attr(ind, 'left') ?? attr(ind, 'start') ?? 0);
    const steps = Math.min(7, Math.round(left / 720));
    if (steps > 0 && level === 0) css.push(`padding-inline-start: ${steps * 40}px`);
    return `${rtl ? ' dir="rtl"' : ''}${css.length > 0 ? ` style="${css.join('; ')}"` : ''}`;
  }

  /** What is inside a paragraph, a link or a tracked change. */
  async #runs(parent: Element, inherited: Element | null, pre = false): Promise<string> {
    let out = '';
    for (const el of kids(parent)) {
      switch (el.localName) {
        case 'r':
          out += await this.#run(el, inherited, pre);
          break;
        case 'hyperlink': {
          const inner = await this.#runs(el, inherited, pre);
          const target = this.#relations.get(attr(el, 'id') ?? '')?.target;
          const anchor = attr(el, 'anchor');
          const url = target ?? (anchor && `${BOOKMARK}${anchor}`);
          out += url ? link(url, inner) : inner;
          break;
        }
        case 'fldSimple': {
          const url = fieldUrl(attr(el, 'instr') ?? '');
          const inner = await this.#runs(el, inherited, pre);
          out += url ? link(url, inner) : inner;
          break;
        }
        case 'ins':
        case 'moveTo':
          out += this.#change('ins', el, await this.#runs(el, inherited, pre));
          break;
        case 'del':
        case 'moveFrom':
          if (this.#options.suggestions)
            out += this.#change('del', el, await this.#runs(el, inherited, pre));
          break;
        case 'oMath':
          out += equation(el, false);
          break;
        case 'oMathPara':
          out += kids(el, 'oMath')
            .map((math) => equation(math, false))
            .join(' ');
          break;
        case 'sdt':
          out += await this.#runs(kid(el, 'sdtContent') ?? el, inherited, pre);
          break;
        case 'smartTag':
        case 'customXml':
        case 'dir':
        case 'bdo':
          out += await this.#runs(el, inherited, pre);
          break;
      }
    }
    return out;
  }

  #change(tag: 'ins' | 'del', el: Element, inner: string): string {
    if (!this.#options.suggestions || !inner) return inner;
    const author = escape(attr(el, 'author') ?? '');
    return `<${tag} data-tei-suggestion="docx-${escape(attr(el, 'id') ?? '')}" data-author="${author}" data-author-name="${author}" datetime="${escape(attr(el, 'date') ?? '')}">${inner}</${tag}>`;
  }

  async #run(el: Element, inherited: Element | null, pre: boolean): Promise<string> {
    const rPr = kid(el, 'rPr');
    if (flag(rPr, 'vanish')) return '';
    let text = '';
    for (const part of kids(el)) {
      const field = this.#fields[this.#fields.length - 1];
      switch (part.localName) {
        case 'fldChar': {
          const type = attr(part, 'fldCharType');
          if (type === 'begin') this.#fields.push({ instruction: '', result: false, url: null });
          else if (type === 'separate' && field) {
            field.result = true;
            field.url = fieldUrl(field.instruction);
          } else if (type === 'end') this.#fields.pop();
          break;
        }
        case 'instrText':
          if (field) field.instruction += part.textContent ?? '';
          break;
        case 't':
        case 'delText':
          text += escape(part.textContent ?? '');
          break;
        case 'tab':
          text += pre ? '\t' : '<span style="white-space: pre-wrap">\t</span>';
          break;
        case 'cr':
          text += pre ? '\n' : '<br>';
          break;
        case 'br':
          if (attr(part, 'type') === 'page') text += pre ? '' : PAGE_BREAK;
          else text += pre ? '\n' : '<br>';
          break;
        case 'noBreakHyphen':
          text += '\u2011';
          break;
        case 'softHyphen':
          text += '\u00AD';
          break;
        case 'sym':
          text += symbol(attr(part, 'font') ?? '', attr(part, 'char') ?? '');
          break;
        case 'ruby': {
          const base = await this.#runs(kid(part, 'rubyBase') ?? part, null);
          const note = kid(part, 'rt')?.textContent ?? '';
          text += `<ruby>${base}<rt>${escape(note)}</rt></ruby>`;
          break;
        }
        case 'footnoteReference':
        case 'endnoteReference': {
          const key = `${part.localName.replace('Reference', '')}/${attr(part, 'id')}`;
          if (!this.#notes.has(key)) break;
          let at = this.#cited.indexOf(key);
          if (at < 0) at = this.#cited.push(key) - 1;
          text += `<sup>[${at + 1}]</sup>`;
          break;
        }
        case 'drawing':
        case 'pict':
        case 'object':
          text += await this.#picture(part);
          break;
        case 'AlternateContent': {
          // The same drawing twice: for newer Word, and for older.
          const choice = kid(part, 'Choice');
          const inner = choice ? await this.#picture(choice) : '';
          text +=
            inner ||
            (kid(part, 'Fallback') ? await this.#picture(kid(part, 'Fallback') as Element) : '');
          break;
        }
      }
    }
    if (!text) return '';
    const field = this.#fields[this.#fields.length - 1];
    if (field && !field.result) return '';
    const html = pre || text === PAGE_BREAK ? text : this.#format(text, rPr, inherited);
    return field?.url ? link(field.url, html) : html;
  }

  #format(text: string, rPr: Element | undefined, inherited: Element | null): string {
    const styles = this.#chain(val(rPr, 'rStyle'));
    const sources = [rPr, ...styles.map((s) => s.rPr), inherited ?? undefined];
    const is = (name: string) => sources.map((s) => flag(s, name)).find((f) => f !== undefined);
    const get = (name: string) => sources.map((s) => kid(s, name)).find(Boolean);
    const linked = styles.some((s) => /hyperlink/i.test(s.name));
    const css: string[] = [];
    const color = attr(get('color'), 'val');
    // A link's blue is the link's, and a heading's colour its theme's.
    if (color && /^[0-9a-f]{6}$/i.test(color) && !linked && !/^000000$/.test(color))
      css.push(`color: #${color}`);
    const highlight = attr(get('highlight'), 'val') ?? 'none';
    const fill = attr(get('shd'), 'fill') ?? '';
    const code = styles.some((s) => /code|verbatim|keyboard/i.test(s.name));
    if (HIGHLIGHTS[highlight]) css.push(`background-color: ${HIGHLIGHTS[highlight]}`);
    else if (/^[0-9a-f]{6}$/i.test(fill) && !/^ffffff$/i.test(fill) && !code)
      css.push(`background-color: #${fill}`);
    const size = Number(attr(get('sz'), 'val') ?? 0);
    if (size > 0 && size !== this.#size && !this.#heading)
      css.push(`font-size: ${Math.round((size / 1.5) * 10) / 10}px`);
    const font = attr(get('rFonts'), 'ascii');
    if (font && font !== this.#font && !this.#heading && !code && /^[\w\s-]+$/.test(font))
      css.push(`font-family: ${font}`);
    let html = text;
    if (css.length > 0) html = `<span style="${css.join('; ')}">${html}</span>`;
    const wrap = (tag: string, wanted: unknown) => {
      if (wanted) html = `<${tag}>${html}</${tag}>`;
    };
    const vertical = attr(get('vertAlign'), 'val');
    wrap('code', code);
    wrap('mark', highlight === 'yellow');
    wrap('sub', vertical === 'subscript');
    wrap('sup', vertical === 'superscript');
    wrap('s', is('strike') || is('dstrike'));
    wrap('u', is('u') && !linked);
    wrap('em', is('i'));
    wrap('strong', is('b') && !this.#heading);
    return html;
  }

  /** The images in a drawing. The text of a text box follows its paragraph. */
  async #picture(el: Element): Promise<string> {
    const box = inside(el, 'txbxContent');
    if (box) {
      const heading = this.#heading;
      this.#boxes.push(await this.#blocks(box));
      this.#heading = heading;
      return '';
    }
    let out = '';
    const extent = inside(el, 'extent');
    const alt = attr(inside(el, 'docPr'), 'descr') ?? attr(inside(el, 'shape'), 'alt') ?? '';
    for (const image of Array.from(el.getElementsByTagName('*'))) {
      const id =
        image.localName === 'blip'
          ? attr(image, 'embed')
          : image.localName === 'imagedata'
            ? attr(image, 'id')
            : null;
      const relation = id ? this.#relations.get(id) : undefined;
      if (!relation || relation.external) continue;
      const src = await this.#save(relation.target);
      if (!src) {
        out += alt ? `<em>[${escape(alt)}]</em>` : '';
        continue;
      }
      const px = (name: string) => Math.round(Number(attr(extent, name) ?? 0) / 9525);
      const size = px('cx') > 0 && px('cy') > 0 ? ` width="${px('cx')}" height="${px('cy')}"` : '';
      out += `<img src="${escape(src)}" alt="${escape(alt)}"${size}>`;
    }
    return out;
  }

  #save(target: string): Promise<string | null> {
    const path = target.startsWith('/') ? target.slice(1) : normal(this.#folder + target);
    let saved = this.#images.get(path);
    if (!saved) {
      saved = (async () => {
        const type = IMAGES[/\.([a-z]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ''];
        // Windows metafiles and the like: nothing a browser can show.
        const data = type ? await this.#archive.read(path) : null;
        if (!data) return null;
        return this.#options.saveImage(new File([data], path.replace(/^.*\//, ''), { type }));
      })();
      this.#images.set(path, saved);
    }
    return saved;
  }

  async #table(el: Element): Promise<string> {
    const heading = this.#heading;
    const grid = kids(kid(el, 'tblGrid'), 'gridCol').map((c) => Number(attr(c, 'w') ?? 0));
    const rows = flatten(el, false, 'tr');
    /** For each column, the cell a merge continues. */
    const held = new Map<number, { rows: number }>();
    const table: { cells: { html: string; attrs: string; rows: number }[]; header: boolean }[] = [];
    for (const row of rows) {
      const trPr = kid(row, 'trPr');
      if (kid(trPr, 'del')) continue;
      const cells: { html: string; attrs: string; rows: number }[] = [];
      let at = Number(val(trPr, 'gridBefore') ?? 0);
      if (at > 0) cells.push({ html: '', attrs: at > 1 ? ` colspan="${at}"` : '', rows: 1 });
      for (const cell of flatten(row, false, 'tc')) {
        const tcPr = kid(cell, 'tcPr');
        const cols = Math.max(1, Number(val(tcPr, 'gridSpan') ?? 1));
        const merge = kid(tcPr, 'vMerge');
        const above = held.get(at);
        if (merge && attr(merge, 'val') !== 'restart' && above) {
          above.rows++;
          at += cols;
          continue;
        }
        const css: string[] = [];
        const fill = attr(kid(tcPr, 'shd'), 'fill') ?? '';
        // The tint this package gives a header cell that has no colour.
        const plain = flag(trPr, 'tblHeader') ? /^(ffffff|f3f4f6)$/i : /^ffffff$/i;
        if (/^[0-9a-f]{6}$/i.test(fill) && !plain.test(fill))
          css.push(`background-color: #${fill}`);
        const align = val(tcPr, 'vAlign');
        if (align === 'center' || align === 'bottom')
          css.push(`vertical-align: ${align === 'center' ? 'middle' : 'bottom'}`);
        const made = {
          html: await this.#blocks(cell),
          attrs: `${cols > 1 ? ` colspan="${cols}"` : ''}${css.length > 0 ? ` style="${css.join('; ')}"` : ''}`,
          rows: 1,
        };
        if (merge) held.set(at, made);
        else held.delete(at);
        cells.push(made);
        at += cols;
      }
      table.push({ cells, header: flag(trPr, 'tblHeader') ?? false });
    }
    this.#heading = heading;
    if (table.length === 0) return '';
    // Columns that share the width evenly are how a table looks without widths.
    const cols = grid.some((w) => Math.abs(w - (grid[0] as number)) > 20)
      ? `<colgroup>${grid.map((w) => `<col style="width: ${Math.round(w / 15)}px">`).join('')}</colgroup>`
      : '';
    const body = table.map(({ cells, header }) => {
      const tag = header ? 'th' : 'td';
      const inner = cells.map(
        (cell) =>
          `<${tag}${cell.attrs}${cell.rows > 1 ? ` rowspan="${cell.rows}"` : ''}>${
            // A header cell is bold already.
            header ? cell.html.replace(/<\/?strong>/g, '') : cell.html
          }</${tag}>`,
      );
      return `<tr>${inner.join('')}</tr>`;
    });
    return `<table>${cols}<tbody>${body.join('')}</tbody></table>`;
  }
}

const BOOKMARK = '#docx-bookmark:';
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"' };
const PAGE_BREAK = '<hr data-tei-page-break>';

/** The blocks in a container, past the wrappers Word puts around some of them. */
function flatten(parent: Element, moved: boolean, only?: string): Element[] {
  return kids(parent).flatMap((el) => {
    if (el.localName === 'sdt') return flatten(kid(el, 'sdtContent') ?? el, moved, only);
    if (/^(customXml|smartTag|ins|moveTo)$/.test(el.localName)) return flatten(el, moved, only);
    if (/^(del|moveFrom)$/.test(el.localName)) return moved ? flatten(el, moved, only) : [];
    return only && el.localName !== only ? [] : [el];
  });
}

const link = (url: string, inner: string) =>
  // A picture stays a picture: links hold text here.
  inner && !/<img /.test(inner) ? `<a href="${escape(url)}">${inner}</a>` : inner;

const fieldUrl = (instruction: string) =>
  /^\s*HYPERLINK\s+"([^"]+)"/i.exec(instruction)?.[1] ?? null;

const normal = (path: string) => {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
};

function equation(el: Element, block: boolean): string {
  const tex = escape(ommlToTex(el));
  const tag = block ? 'div' : 'span';
  if (!tex) return '';
  return `<${tag} data-tei-equation="${block ? 'block' : 'inline'}" data-tex="${tex}">${tex}</${tag}>`;
}

/** Characters from symbol fonts, which have no meaning without the font. */
function symbol(font: string, char: string): string {
  const code = Number.parseInt(char, 16);
  if (!Number.isFinite(code)) return '';
  const own = code >= 0xf000 ? code - 0xf000 : code;
  if (/wingdings/i.test(font))
    return { 252: '✓', 251: '✗', 254: '☑', 253: '☒', 168: '☐', 224: '→', 167: '▪' }[own] ?? '•';
  if (/symbol/i.test(font)) return { 183: '•', 174: '→', 176: '°', 177: '±' }[own] ?? '•';
  return escape(String.fromCodePoint(own));
}

/** List paragraphs, which only know their level, as lists inside lists. */
function lists(items: readonly Item[]): string {
  let at = 0;
  const kind = (item: Item) => (item.checked !== null ? 'check' : item.ordered ? 'ol' : 'ul');
  const build = (level: number): string => {
    let out = '';
    while (at < items.length && (items[at] as Item).level >= level) {
      const first = items[at] as Item;
      const type = kind(first);
      const tag = type === 'ol' ? 'ol' : 'ul';
      out += `<${tag}${type === 'ol' && first.start !== 1 && first.level === level ? ` start="${first.start}"` : ''}${type === 'check' ? ' class="contains-task-list"' : ''}>`;
      while (at < items.length) {
        const item = items[at] as Item;
        if (item.level < level || (item.level === level && kind(item) !== type)) break;
        // A level skipped on the way in is a list with nothing but a list in it.
        if (item.level > level) {
          out += `<li>${build(level + 1)}</li>`;
          continue;
        }
        at++;
        const next = items[at];
        const nested = next && next.level > level ? build(level + 1) : '';
        out += `<li${type === 'check' ? ` class="task-list-item"` : ''}>${
          type === 'check'
            ? `<input type="checkbox" disabled${item.checked ? ' checked' : ''}>`
            : ''
        }${item.html}${nested}</li>`;
      }
      out += `</${tag}>`;
    }
    return out;
  };
  return build(0);
}
