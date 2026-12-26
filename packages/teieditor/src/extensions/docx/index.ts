import { getPeerDependencyFromEditor } from '@lexical/extension';
import { defineTeiExtension, getExtensionOptions, getPeerOptions } from '../../core/define.js';
import type { TeiEditor } from '../../core/editor.js';
import { download, upload } from '../../icons/index.js';
import { addDocumentFileKind, saveFile } from '../../utils/document-files.js';
import { chooseFiles, readAsDataURL } from '../../utils/files.js';
import { Html, parseInert } from '../html/index.js';
import type { DocxWriteOptions } from './write.js';

export type { DocxWriteOptions } from './write.js';

const REVIEW = '@teispace/teieditor/review';
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

declare module '@teispace/teieditor' {
  interface TeiCommands {
    /** Save the document as a Word file the browser downloads. */
    downloadDocx: [filename?: string];
    /** Ask for a Word file and replace the document with it. */
    openDocx: [];
  }
}

export interface DocxOptions {
  /** A downloaded file's name, before `.docx`. Default: DocumentActions' own, or `'document'`. */
  filename: string | null;
  /** The document's title in the file's properties. Default: the file's name. */
  title: string | null;
  /** The author in the file's properties. */
  author: string;
  /** Paper. Default `'a4'`. */
  page: 'a4' | 'letter';
  /** The body font. Default `'Calibri'`. */
  font: string;
  /**
   * An image's file, to put in the document, or `null` to leave it out.
   * Default: `data:` images as they are, others fetched, so images on
   * another site need its CORS headers. One that cannot be read leaves its
   * description in its place.
   */
  loadImage: ((src: string) => Promise<Blob | null>) | null;
  /**
   * Where an imported image is kept: resolve with its URL, or `null` to
   * leave it out. Default: the Image extension's `upload`, or a `data:` URL
   * where that extension allows them.
   */
  saveImage: ((file: File) => Promise<string | null>) | null;
  /**
   * With Review installed, write suggestions as Word's tracked changes and
   * read those as suggestions. Off, the document is written as Review's
   * `exportMode` says, and read with every change accepted. Default true.
   */
  trackChanges: boolean;
  /** The largest file read, in bytes. Default 20 MB. */
  maxFileSize: number;
  /** Told when a file cannot be read. Default: announced, and logged as a warning. */
  onError: ((error: Error, editor: TeiEditor) => void) | null;
}

const DEFAULTS: DocxOptions = {
  filename: null,
  title: null,
  author: '',
  page: 'a4',
  font: 'Calibri',
  loadImage: null,
  saveImage: null,
  trackChanges: true,
  maxFileSize: 20 * 1024 * 1024,
  onError: null,
};

const optionsOf = (editor: TeiEditor, own: Partial<DocxOptions>): DocxOptions => {
  const installed = getExtensionOptions(editor, Docx);
  const options = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS) as (keyof DocxOptions)[])
    Object.assign(options, { [key]: own[key] ?? installed?.[key] ?? DEFAULTS[key] });
  return options;
};

/** The document's HTML, with suggestions marked when they are to be tracked changes. */
function markedHTML(editor: TeiEditor, track: boolean): string {
  const review = getPeerDependencyFromEditor(editor.lexical, REVIEW as never) as
    | { output: { options: { exportMode: { value: string } } } }
    | undefined;
  const mode = review?.output.options.exportMode;
  if (!track || !mode) return editor.getHTML();
  const before = mode.value;
  mode.value = 'marked';
  try {
    return editor.getHTML();
  } finally {
    mode.value = before;
  }
}

/**
 * The document as a Word file. Everything the editor's HTML holds is
 * written with Word's own features: heading styles, numbering, tables with
 * merged cells, pictures, equations, links to headings, tracked changes.
 */
export async function exportDocx(editor: TeiEditor, own: Partial<DocxOptions> = {}): Promise<Blob> {
  const options = optionsOf(editor, own);
  // Read before anything is awaited: what is written is the document now.
  const html = markedHTML(editor, options.trackChanges);
  const [{ imageSources, writeDocx }, { fetchImage, loadImages }] = await Promise.all([
    import('./write.js'),
    import('./images.js'),
  ]);
  const { body } = parseInert(editor, html, 'text/html');
  const images = await loadImages(imageSources(body), options.loadImage ?? fetchImage);
  const settings: DocxWriteOptions = {
    title: options.title ?? '',
    author: options.author,
    page: options.page,
    font: options.font,
  };
  return new Blob([await writeDocx(body, images, settings)], { type: TYPE });
}

/**
 * Replace the document with a Word file. Rejects, with the document as it
 * was, when the file is not one or is too large.
 */
export async function importDocx(
  editor: TeiEditor,
  file: Blob,
  own: Partial<DocxOptions> = {},
): Promise<void> {
  const options = optionsOf(editor, own);
  if (file.size > options.maxFileSize)
    throw new RangeError(`teieditor: the file is larger than ${options.maxFileSize} bytes`);
  const [{ readDocx }, data] = await Promise.all([import('./read.js'), file.arrayBuffer()]);
  const html = await readDocx(new Uint8Array(data), {
    saveImage: options.saveImage ?? ((image) => keepImage(editor, image)),
    // Text and XML pack down about tenfold; far more than that is a trap.
    maxUnpacked: Math.max(options.maxFileSize * 10, 50 * 1024 * 1024),
    parse: (xml) => parseInert(editor, xml, 'application/xml'),
    suggestions: options.trackChanges && getPeerOptions(editor.lexical, REVIEW) !== undefined,
  });
  editor.setContent(html, 'html');
}

/** An imported image goes where one that is pasted would. */
async function keepImage(editor: TeiEditor, file: File): Promise<string | null> {
  const image = getPeerOptions<{
    upload:
      | ((
          file: File,
          context: { onProgress: (n: number) => void; signal: AbortSignal },
        ) => Promise<string | { src: string }>)
      | null;
    dataUrls: boolean;
  }>(editor.lexical, '@teispace/teieditor/image');
  if (!image) return null;
  if (!image.upload) return image.dataUrls ? readAsDataURL(file) : null;
  try {
    const result = await image.upload(file, {
      onProgress: () => {},
      signal: new AbortController().signal,
    });
    return typeof result === 'string' ? result : result.src;
  } catch {
    return null;
  }
}

const nameOf = (editor: TeiEditor): string =>
  getExtensionOptions(editor, Docx)?.filename ??
  getPeerOptions<{ filename: string }>(editor.lexical, '@teispace/teieditor/document-actions')
    ?.filename ??
  'document';

/** Save the document as a Word file the browser downloads. */
export async function downloadDocx(editor: TeiEditor, filename?: string): Promise<void> {
  const name = filename ?? `${nameOf(editor)}.docx`;
  const doc = editor.lexical.getRootElement()?.ownerDocument ?? document;
  const title = getExtensionOptions(editor, Docx)?.title ?? name.replace(/\.[^.]*$/, '');
  saveFile(doc, await exportDocx(editor, { title }), name);
}

/** Tell the app, or the reader, that a file did not make it. */
function report(editor: TeiEditor, id: string, cause: unknown, name = ''): void {
  const error = new Error(editor.t(id, { name }), { cause });
  const own = getExtensionOptions(editor, Docx)?.onError;
  if (own) {
    own(error, editor);
    return;
  }
  editor.announce(error.message);
  console.warn('teieditor:', error.message, cause);
}

const busy = (editor: TeiEditor): boolean =>
  (editor as unknown as { isActive(name: string): boolean }).isActive('markdownSource');

/**
 * Word files: Import… takes a `.docx`, and Export writes one, in the
 * document menu when DocumentActions is there. Nothing to install: the
 * reader and the writer are the package's own and load when first used.
 * `exportDocx`, `importDocx` and `downloadDocx` are also plain functions.
 */
export const Docx = defineTeiExtension({
  name: '@teispace/teieditor/docx',
  config: { ...DEFAULTS },
  dependencies: [Html],
  commands: {
    downloadDocx: {
      run: ({ editor }, filename?: string) => {
        if (busy(editor)) return false;
        downloadDocx(editor, filename).catch((error) => report(editor, 'docx.error.write', error));
      },
      can: ({ editor }) => !busy(editor),
    },
    openDocx: {
      run: ({ editor }) => {
        if (!editor.isEditable || busy(editor)) return false;
        const doc = editor.lexical.getRootElement()?.ownerDocument ?? document;
        void chooseFiles(doc, { accept: `.docx,${TYPE}` }).then(async ([file]) => {
          if (!file) return;
          await importDocx(editor, file).catch((error) =>
            report(editor, 'docx.error.read', error, file.name),
          );
        });
      },
      can: ({ editor }) => editor.isEditable && !busy(editor),
    },
  },
  register: ({ editor, options }) =>
    addDocumentFileKind(editor, {
      ending: 'docx',
      type: TYPE,
      open: (file) => importDocx(editor, file),
      maxFileSize: () => options.maxFileSize,
    }),
  icons: { download, openFile: upload },
  messages: {
    'document.export': 'Export',
    'docx.open': 'Import from Word…',
    'docx.export': 'Word (.docx)',
    'docx.error.read': '“{name}” could not be read as a Word document.',
    'docx.error.write': 'The Word document could not be made.',
  },
  items: [
    {
      id: 'export-docx',
      label: 'docx.export',
      icon: 'download',
      in: ['document'],
      group: 'export',
      order: 10,
      command: 'downloadDocx',
    },
    {
      // Import… takes Word files itself where DocumentActions is installed.
      id: 'openDocx',
      label: 'docx.open',
      icon: 'openFile',
      in: ['document'],
      group: 'file',
      order: 1,
      command: 'openDocx',
      visible: (editor: TeiEditor) => !editor.extension('@teispace/teieditor/document-actions'),
    },
  ],
});
