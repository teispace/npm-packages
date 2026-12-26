/**
 * Saved content in, HTML, Markdown, text or JSON out, without a browser:
 * for server components, SSR, emails, feeds and search indexes. It runs the
 * same extensions and the same exporters as `editor.getHTML()` in the
 * browser, so a page rendered here matches what the editor shows.
 *
 * Needs `@lexical/headless` (an optional peer), which brings happy-dom for
 * the exporters that build DOM nodes.
 *
 * ```ts
 * import { renderToHTML } from '@teispace/teieditor/server';
 * import { StarterKit } from '@teispace/teieditor/extensions/starter-kit';
 *
 * const html = renderToHTML(post.body, { extensions: [StarterKit] });
 * ```
 */
import { HeadlessExtension } from '@lexical/headless';
import { withDOM } from '@lexical/headless/dom';
import { createTeiEditor, type TeiEditorOptions } from '../core/create.js';
import type { ContentFormat } from '../core/editor.js';

export interface ConvertOptions
  extends Pick<TeiEditorOptions, 'extensions' | 'namespace' | 'theme' | 'markdown'> {
  /** How `content` is written. Default: JSON for objects, HTML for strings. */
  from?: ContentFormat;
}

/**
 * happy-dom (what `@lexical/headless` installs) removes a node replaced
 * with itself, where the DOM standard leaves it be; Lexical's HTML export
 * does just that for each table, so without this every table would vanish
 * from server HTML. Fixed only where it is broken, and only for the call.
 * Returns the undo.
 */
function fixSelfReplace(window: { Element?: typeof Element; document: Document }): () => void {
  const proto = window.Element?.prototype;
  if (!proto) return () => {};
  const parent = window.document.createElement('div');
  const child = window.document.createElement('span');
  parent.append(child);
  child.replaceWith(child);
  if (child.parentNode === parent) return () => {};
  const original = proto.replaceWith;
  proto.replaceWith = function (this: Element, ...nodes: Array<Node | string>) {
    if (nodes.length === 1 && nodes[0] === this) return;
    original.apply(this, nodes);
  };
  return () => {
    proto.replaceWith = original;
  };
}

/**
 * Read `content` as `options.from` and write it as `to`. Content that does
 * not parse throws, as `setContent` does; nothing is half-converted.
 *
 * Synchronous on purpose: while it runs, a DOM is installed on `globalThis`
 * (when there is none already), and nothing else may run in between.
 */
export function convert(content: unknown, to: ContentFormat, options: ConvertOptions): unknown {
  const { from, extensions, ...rest } = options;
  return withDOM((window) => {
    const unfix = fixSelfReplace(window as unknown as Parameters<typeof fixSelfReplace>[0]);
    let editor: ReturnType<typeof createTeiEditor> | undefined;
    try {
      editor = createTeiEditor({
        ...rest,
        extensions: [HeadlessExtension, ...extensions],
        content,
        contentFormat: from,
        editable: false,
        onError: (error) => {
          throw error;
        },
      });
      return editor.getContent(to);
    } finally {
      editor?.destroy();
      unfix();
    }
  });
}

/** HTML for display: the same markup `editor.getHTML()` gives. */
export function renderToHTML(content: unknown, options: ConvertOptions): string {
  return convert(content, 'html', options) as string;
}

/** Markdown, through the installed extensions' transformers. */
export function toMarkdown(content: unknown, options: ConvertOptions): string {
  return convert(content, 'markdown', options) as string;
}

/** Plain text: for search indexes, previews and notifications. */
export function toText(content: unknown, options: ConvertOptions): string {
  return convert(content, 'text', options) as string;
}

/** Lexical JSON, from HTML or Markdown: for imports and migrations. */
export function toJSON(content: unknown, options: ConvertOptions): unknown {
  return convert(content, 'json', options);
}

export interface RenderToDocxOptions extends ConvertOptions {
  /** The document's title in the file's properties. */
  title?: string;
  /** The author in the file's properties. */
  author?: string;
  /** Paper. Default `'a4'`. */
  page?: 'a4' | 'letter';
  /** The body font. Default `'Calibri'`. */
  font?: string;
  /**
   * An image's file, or `null` to leave it out. By default only `data:`
   * images are put in: a server that fetches whatever address a document
   * names can be made to read what only it can reach. Fetch the hosts you
   * know here. PNG, JPEG, GIF and BMP work; any other leaves its description.
   */
  loadImage?: (src: string) => Promise<Blob | null>;
}

/**
 * A Word file's bytes. Not synchronous as the rest is, since images are
 * loaded: the DOM is only there for the steps before and after.
 */
export async function renderToDocx(
  content: unknown,
  options: RenderToDocxOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const { title, author, page, font, loadImage, ...rest } = options;
  const html = renderToHTML(content, rest);
  const [{ docxFiles, imageSources }, { fetchImage, loadImages }, { zip }] = await Promise.all([
    import('../extensions/docx/write.js'),
    import('../extensions/docx/images.js'),
    import('../extensions/docx/zip.js'),
  ]);
  const parsed = <T>(use: (body: HTMLElement) => T): T =>
    withDOM((window) => {
      const body = window.document.createElement('div') as unknown as HTMLElement;
      body.innerHTML = html;
      return use(body);
    });
  const images = await loadImages(
    parsed(imageSources),
    loadImage ?? (async (src) => (/^data:/i.test(src) ? fetchImage(src) : null)),
  );
  return zip(parsed((body) => docxFiles(body, images, { title, author, page, font })));
}
