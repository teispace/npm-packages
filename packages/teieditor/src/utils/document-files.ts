import type { TeiEditor } from '../core/editor.js';

/** A kind of file, beyond the text formats, that a document opens from. */
export interface DocumentFileKind {
  /** Its name's ending, without the dot. */
  ending: string;
  type: string;
  /** Replace the document with the file; throws or rejects when it cannot. */
  open: (file: File) => Promise<void>;
  maxFileSize: () => number;
}

const kinds = new WeakMap<TeiEditor, Set<DocumentFileKind>>();

/** Let Import… take a kind of file. Returns the undo. */
export function addDocumentFileKind(editor: TeiEditor, kind: DocumentFileKind): () => void {
  const own = kinds.get(editor) ?? new Set();
  kinds.set(editor, own.add(kind));
  return () => {
    own.delete(kind);
  };
}

/** The kinds of file added to an editor. */
export function documentFileKinds(editor: TeiEditor): readonly DocumentFileKind[] {
  return [...(kinds.get(editor) ?? [])];
}

/**
 * Have the browser save a file: a Blob behind an object URL, so nothing
 * inline is needed (a strict CSP allows it).
 */
export function saveFile(doc: Document, blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  link.hidden = true;
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
