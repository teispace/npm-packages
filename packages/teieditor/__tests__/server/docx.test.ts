// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { unzip } from '../../src/extensions/docx/zip.js';
import { Image } from '../../src/extensions/image/index.js';
import { StarterKit } from '../../src/extensions/starter-kit/index.js';
import { Table } from '../../src/extensions/table/index.js';
import { renderToDocx } from '../../src/server/index.js';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';
const options = { extensions: [StarterKit, Table, Image.configure({ dataUrls: true })] };

const documentOf = async (data: Uint8Array<ArrayBuffer>) =>
  new TextDecoder().decode((await unzip(data, 1e7).read('word/document.xml')) as Uint8Array);

describe('Word files on the server', () => {
  it('are written with no DOM globals, and fetch nothing on their own', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch');
    const data = await renderToDocx(
      `<h1>Title</h1><p>a <strong>b</strong></p><ul><li>c</li></ul><table><tbody><tr><td>d</td></tr></tbody></table><img src="${PNG}" alt="Dot"><img src="http://169.254.169.254/x.png" alt="Inside">`,
      { ...options, title: 'Report' },
    );
    expect(fetched).not.toHaveBeenCalled();
    expect(globalThis.document).toBeUndefined();
    const xml = await documentOf(data);
    expect(xml).toContain('<w:pStyle w:val="Heading1"/>');
    expect(xml).toMatch(/<w:b\/>.*b<\/w:t>/);
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('descr="Dot"');
    expect(xml).toContain('[Inside]');
    const core = await unzip(data, 1e7).read('docProps/core.xml');
    expect(new TextDecoder().decode(core as Uint8Array)).toContain('<dc:title>Report</dc:title>');
  });

  it('take the images the app loads', async () => {
    const seen: string[] = [];
    const data = await renderToDocx('<img src="https://cdn.test/a.png" alt="A">', {
      ...options,
      loadImage: async (src) => {
        seen.push(src);
        return (await fetch(PNG)).blob();
      },
    });
    expect(seen).toEqual(['https://cdn.test/a.png']);
    expect(await documentOf(data)).toContain('<w:drawing>');
  });
});
