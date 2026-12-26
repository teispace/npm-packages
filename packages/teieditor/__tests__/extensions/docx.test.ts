import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { importFile } from '../../src/extensions/document-actions/index.js';
import { readImage } from '../../src/extensions/docx/images.js';
import { Docx, downloadDocx, exportDocx, importDocx } from '../../src/extensions/docx/index.js';
import { mathToOmml, ommlToTex } from '../../src/extensions/docx/math.js';
import { toHex } from '../../src/extensions/docx/write.js';
import { unzip, zip } from '../../src/extensions/docx/zip.js';
import { Review } from '../../src/extensions/review/index.js';
import { createTeiEditor, type TeiEditor } from '../../src/index.js';
import { full } from '../../src/presets/index.js';

const editors: TeiEditor[] = [];
afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function make(content = '', extensions: readonly unknown[] = full.extensions): TeiEditor {
  const editor = createTeiEditor({
    extensions: extensions as never,
    content,
    format: 'html',
  } as never);
  editors.push(editor);
  return editor;
}

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';

const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const partOf = async (blob: Blob, path: string) =>
  new TextDecoder().decode((await unzip(await bytes(blob), 1e8).read(path)) ?? new Uint8Array());

/** Out to a Word file and back into a new editor. */
async function trip(html: string, extensions?: readonly unknown[]): Promise<string> {
  const blob = await exportDocx(make(html, extensions));
  const back = make('', extensions);
  await importDocx(back, blob);
  return back.getHTML();
}

/** A .docx someone else could have written. */
async function docx(body: string, parts: Record<string, string> = {}): Promise<Blob> {
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const files = new Map<string, string>([
    [
      '_rels/.rels',
      '<Relationships xmlns="x"><Relationship Id="a" Type="http://x/officeDocument" Target="/word/document.xml"/></Relationships>',
    ],
    [
      'word/document.xml',
      `<w:document ${w} xmlns:r="r" xmlns:m="m" xmlns:w14="w14"><w:body>${body}</w:body></w:document>`,
    ],
  ]);
  for (const [name, inner] of Object.entries(parts))
    files.set(`word/${name}`, inner.replace('NS', w));
  return new Blob([await zip(files)]);
}

async function read(body: string, parts?: Record<string, string>, extensions?: readonly unknown[]) {
  const editor = make('', extensions);
  await importDocx(editor, await docx(body, parts));
  return editor.getHTML();
}

const p = (inner: string, pPr = '') => `<w:p><w:pPr>${pPr}</w:pPr>${inner}</w:p>`;
const r = (text: string, rPr = '') => `<w:r><w:rPr>${rPr}</w:rPr><w:t>${text}</w:t></w:r>`;

describe('Docx: there and back', () => {
  const same: Record<string, string> = {
    'headings and paragraphs': '<h1>One</h1><p>Text</p><h2>Two</h2><h6>Six</h6>',
    'text formats':
      '<p>a <strong>bold</strong> <em>italic</em> <u>under</u> <s>struck</s> <code>code</code> H<sub>2</sub>O x<sup>2</sup></p>',
    links: '<p>see <a href="https://example.com/a?b=1&amp;c=2">this</a> now</p>',
    'nested lists': '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>',
    'a numbered list that starts late': '<ol start="4"><li>d</li><li>e</li></ol>',
    'two numbered lists': '<ol><li>a</li></ol><p>between</p><ol><li>b</li></ol>',
    quote: '<blockquote>Said</blockquote>',
    'a rule and a page break': '<p>a</p><hr><p>b</p><hr data-tei-page-break=""><p>c</p>',
    'a blank line': '<p>a</p><p><br></p><p>b</p>',
    'text characters': '<p>a &lt;b&gt; &amp; "c" 日本語 🎉</p>',
  };
  for (const [what, html] of Object.entries(same)) {
    it(`keeps ${what}`, async () => {
      expect(await trip(html)).toBe(make(html).getHTML());
    });
  }

  it('keeps check lists', async () => {
    const html = await trip(
      '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox" checked disabled>done</li><li class="task-list-item"><input type="checkbox" disabled>open</li></ul>',
    );
    expect(html).toMatch(/checked=""[^>]*>done/);
    expect(html).toContain('open');
    expect(html).not.toMatch(/checked=""[^>]*>open|[☐☒]/);
  });

  it('keeps code with its lines and tabs', async () => {
    const html = await trip('<pre><code>if (a) {\n\tb();\n}\n\nc();</code></pre>');
    const host = document.createElement('div');
    host.innerHTML = html;
    expect(host.querySelectorAll('pre')).toHaveLength(1);
    expect(host.querySelector('pre')?.textContent).toBe('if (a) {\n\tb();\n}\n\nc();');
  });

  it('keeps merged cells and header cells', async () => {
    const html = await trip(
      '<table><tbody><tr><th>h1</th><th>h2</th><th>h3</th></tr><tr><td rowspan="2">a</td><td colspan="2">b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table>',
    );
    const host = document.createElement('div');
    host.innerHTML = html;
    const cells = Array.from(host.querySelectorAll('td, th'), (cell) => [
      cell.tagName,
      cell.textContent?.trim(),
      cell.getAttribute('rowspan') ?? '1',
      cell.getAttribute('colspan') ?? '1',
    ]);
    expect(cells).toEqual([
      ['TH', 'h1', '1', '1'],
      ['TH', 'h2', '1', '1'],
      ['TH', 'h3', '1', '1'],
      ['TD', 'a', '2', '1'],
      ['TD', 'b', '1', '2'],
      ['TD', 'c', '1', '1'],
      ['TD', 'd', '1', '1'],
    ]);
  });

  it('keeps alignment, indent, direction, colour and size', async () => {
    const html = await trip(
      '<p style="text-align: center">mid</p><p style="padding-inline-start: 40px">in</p><p dir="rtl">שלום</p><p><span style="color: #ff0000; font-size: 20px">red</span></p>',
    );
    expect(html).toContain('text-align: center');
    expect(html).toContain('padding-inline-start: 40px');
    expect(html).toContain('dir="rtl"');
    expect(html).toMatch(/color: (#ff0000|rgb\(255, 0, 0\))/);
    expect(html).toContain('font-size: 20px');
  });

  it('keeps suggestions as tracked changes, and leaves the export mode as it was', async () => {
    const extensions = [...full.extensions, Review];
    const html =
      '<p>a <ins data-tei-suggestion="s1" data-author="u1" data-author-name="Ann" datetime="2026-01-02T03:04:05Z">new</ins> <del data-tei-suggestion="s2" data-author="u1" data-author-name="Ann" datetime="2026-01-02T03:04:05Z">old</del></p>';
    const editor = make(html, extensions);
    const before = editor.getHTML();
    const blob = await exportDocx(editor);
    expect(editor.getHTML()).toBe(before);
    const xml = await partOf(blob, 'word/document.xml');
    expect(xml).toMatch(/<w:ins [^>]*w:author="Ann"[^>]*>.*new/);
    expect(xml).toMatch(/<w:del .*<w:delText[^>]*>old/);
    const accepted = make();
    await importDocx(accepted, blob);
    expect(accepted.getText()).toContain('new');
    expect(accepted.getText()).not.toContain('old');
    const tracked = make('', extensions);
    await importDocx(tracked, blob);
    expect(
      (await partOf(await exportDocx(tracked), 'word/document.xml')).match(/<w:(ins|del) /g),
    ).toHaveLength(2);
  });
});

describe('Docx: writing', () => {
  it('is a file other software reads', async () => {
    if (process.platform !== 'darwin') return;
    const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(`${tmpdir()}/tei-docx-`);
    try {
      writeFileSync(
        `${dir}/a.docx`,
        await bytes(
          await exportDocx(
            make(
              '<h1>Title</h1><p>Body</p><ul><li>item</li></ul><table><tbody><tr><td>cell</td></tr></tbody></table>',
            ),
          ),
        ),
      );
      const text = execFileSync('/usr/bin/textutil', [
        '-convert',
        'txt',
        '-stdout',
        `${dir}/a.docx`,
      ]);
      for (const word of ['Title', 'Body', 'item', 'cell']) expect(String(text)).toContain(word);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('puts pictures in the file, with their size and description', async () => {
    const blob = await exportDocx(make(`<img src="${PNG}" alt="A dot">`));
    const files = unzip(await bytes(blob), 1e8);
    expect(files.has('word/media/image1.png')).toBe(true);
    const xml = await partOf(blob, 'word/document.xml');
    expect(xml).toContain('descr="A dot"');
    expect(xml).toContain('cx="19050" cy="28575"');
    const back = make();
    await importDocx(back, blob, { saveImage: async (file) => `https://cdn.test/${file.name}` });
    expect(back.getHTML()).toContain('src="https://cdn.test/image1.png"');
    expect(back.getHTML()).toContain('alt="A dot"');
  });

  it('writes the description of a picture it cannot have', async () => {
    const blob = await exportDocx(make('<img src="https://a.test/x.png" alt="Gone">'), {
      loadImage: async () => {
        throw new Error('no');
      },
    });
    expect(await partOf(blob, 'word/document.xml')).toContain('[Gone]');
  });

  it('writes well-formed parts, with nothing a link should not say', async () => {
    const blob = await exportDocx(
      make('<p>\u0001a &amp; b</p><p><a href="https://x.test/?a=1&amp;b=&quot;2">l</a></p>'),
      { title: 'A & "B"', author: '<me>' },
    );
    const files = unzip(await bytes(blob), 1e8);
    for (const path of [
      'word/document.xml',
      'word/styles.xml',
      'word/numbering.xml',
      'word/_rels/document.xml.rels',
      'docprops/core.xml',
      '[content_types].xml',
    ]) {
      const text = new TextDecoder().decode((await files.read(path)) as Uint8Array);
      const parsed = new DOMParser().parseFromString(text, 'application/xml');
      expect(parsed.getElementsByTagName('parsererror'), path).toHaveLength(0);
    }
  });

  it('knows the size of each kind of picture Word takes', () => {
    const image = (...head: number[]) =>
      readImage(Uint8Array.from([...head, ...Array(30).fill(0)]));
    expect(image(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 5, 1, 7, 0)).toMatchObject({
      type: 'gif',
      width: 261,
      height: 7,
    });
    // An EXIF segment comes before the frame that has the size.
    expect(
      image(0xff, 0xd8, 0xff, 0xe1, 0, 4, 9, 9, 0xff, 0xc2, 0, 17, 8, 0, 20, 1, 0),
    ).toMatchObject({ type: 'jpeg', width: 256, height: 20 });
    expect(image(0x52, 0x49, 0x46, 0x46)).toBeNull();
  });

  it('reads colours as CSS writes them', () => {
    expect(toHex('#abc')).toBe('AABBCC');
    expect(toHex('rgb(1, 2, 3)')).toBe('010203');
    expect(toHex('rgba(0, 0, 0, 0.5)')).toBe('808080');
    expect(toHex('rgb(0 0 0 / 0%)')).toBeNull();
    expect(toHex('var(--x)')).toBeNull();
  });
});

describe('Docx: reading files from Word', () => {
  const styles = `<w:styles NS><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>
    <w:style w:type="paragraph" w:styleId="H2"><w:name w:val="heading 2"/></w:style>
    <w:style w:type="paragraph" w:styleId="Mine"><w:name w:val="My section"/><w:basedOn w:val="H2"/></w:style>
    <w:style w:type="paragraph" w:styleId="T"><w:name w:val="Title"/></w:style></w:styles>`;
  // The part's relations are not needed for these.
  const numbering = `<w:numbering NS><w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="3"><w:abstractNumId w:val="7"/></w:num></w:numbering>`;
  const li = (text: string, level = 0) =>
    p(r(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="3"/></w:numPr>`);

  it('follows styles made from the headings', async () => {
    const html = await read(
      p(r('Top'), '<w:pStyle w:val="T"/>') + p(r('Part'), '<w:pStyle w:val="Mine"/>'),
      { 'styles.xml': styles },
    );
    expect(html).toMatch(/<h1[^>]*>Top<\/h1><h2[^>]*>Part<\/h2>/);
  });

  it('goes on counting after a paragraph between items', async () => {
    const html = await read(li('a') + li('deep', 1) + p(r('x')) + li('b'), {
      'numbering.xml': numbering,
    });
    expect(html).toMatch(
      /<ol><li>a<ul><li>deep<\/li><\/ul><\/li><\/ol><p>x<\/p><ol start="2"><li>b/,
    );
  });

  it('reads field links, and leaves hidden text and field codes out', async () => {
    const field = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
    const html = await read(
      p(
        `${field('begin')}<w:r><w:instrText> HYPERLINK "https://a.test/" </w:instrText></w:r>${field('separate')}${r('go')}${field('end')}${r('secret', '<w:vanish/>')}${r(' on')}`,
      ),
    );
    expect(html).toBe('<p><a href="https://a.test/">go</a> on</p>');
  });

  it('takes the look most of the text has as the document’s own', async () => {
    const look = '<w:rFonts w:ascii="Times"/><w:sz w:val="28"/>';
    const html = await read(
      p(
        r('Most of the text looks like this', look) +
          r(' but', '<w:rFonts w:ascii="Arial"/><w:sz w:val="28"/>'),
      ),
    );
    expect(html).toMatch(
      /^<p>Most of the text looks like this<span style="font-family: Arial;[^"]*"> but/,
    );
  });

  it('points links inside the document at the headings', async () => {
    const heading = (name: string) =>
      p(
        `<w:bookmarkStart w:id="1" w:name="${name}"/>${r('Same')}<w:bookmarkEnd w:id="1"/>`,
        '<w:outlineLvl w:val="1"/>',
      );
    const to = (name: string) => p(`<w:hyperlink w:anchor="${name}">${r(name)}</w:hyperlink>`);
    const html = await read(heading('_a') + heading('_b') + to('_b') + to('_gone'));
    expect(html).toContain('<h2 id="same-1">');
    expect(html).toContain('<a href="#same-1">_b</a>');
    expect(html).toContain('<p>_gone</p>');
  });

  it('does not let a script link through', async () => {
    const html = await read(
      p(`<w:fldSimple w:instr='HYPERLINK "javascript:alert(1)"'>${r('x')}</w:fldSimple>`),
    );
    expect(html).not.toContain('javascript');
  });

  it('keeps footnotes at the end', async () => {
    const html = await read(p(`${r('a')}<w:r><w:footnoteReference w:id="2"/></w:r>`), {
      'footnotes.xml': `<w:footnotes NS><w:footnote w:id="2">${p(r(' The note'))}</w:footnote></w:footnotes>`,
    });
    expect(html).toMatch(/a<sup>\[1\]<\/sup>.*<hr><ol><li>The note<\/li><\/ol>/);
  });

  it('refuses what is not a Word file, and leaves the document alone', async () => {
    const editor = make('<p>mine</p>');
    await expect(importDocx(editor, new Blob(['hello']))).rejects.toThrow(/not a readable/);
    await expect(
      importDocx(editor, await docx('', { 'styles.xml': '<!DOCTYPE x [<!ENTITY a "b">]><x/>' })),
    ).rejects.toThrow(/not a readable/);
    await expect(importDocx(editor, new Blob(['12345']), { maxFileSize: 2 })).rejects.toThrow(
      RangeError,
    );
    expect(editor.getHTML()).toBe('<p>mine</p>');
  });

  it('stops at a file that unpacks to too much', async () => {
    const big = await zip(new Map([['a', 'x'.repeat(100_000)]]));
    expect(big.length).toBeLessThan(2000);
    await expect(unzip(big, 10_000).read('a')).rejects.toThrow(RangeError);
    const archive = unzip(big, 150_000);
    await archive.read('a');
    await expect(archive.read('a')).rejects.toThrow(RangeError);
  });
});

describe('Docx: equations', () => {
  const omml = (inner: string) =>
    new DOMParser().parseFromString(
      `<m:oMath xmlns:m="m" xmlns:w="w">${inner}</m:oMath>`,
      'application/xml',
    ).documentElement;
  const mr = (text: string) => `<m:r><m:t>${text}</m:t></m:r>`;

  it('reads Word equations as TeX', () => {
    expect(ommlToTex(omml(`<m:f><m:num>${mr('a')}</m:num><m:den>${mr('b')}</m:den></m:f>`))).toBe(
      '\\frac{a}{b}',
    );
    expect(
      ommlToTex(
        omml(
          `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${mr('i=1')}</m:sub><m:sup>${mr('n')}</m:sup><m:e>${mr('i')}</m:e></m:nary>`,
        ),
      ),
    ).toBe('\\sum_{i=1}^{n} i');
    expect(ommlToTex(omml(mr('50%')))).toBe('50\\%');
    expect(ommlToTex(omml(mr('a^b')))).not.toContain('a^b');
  });

  it('reads the rest of what Word draws', () => {
    const e = `<m:e>${mr('x')}</m:e>`;
    const cases: [string, string][] = [
      [`<m:rad><m:radPr><m:degHide/></m:radPr><m:deg/>${e}</m:rad>`, '\\sqrt{x}'],
      [`<m:rad><m:deg>${mr('3')}</m:deg>${e}</m:rad>`, '\\sqrt[3]{x}'],
      [`<m:sSup>${e}<m:sup>${mr('2')}</m:sup></m:sSup>`, '{x}^{2}'],
      [`<m:sSub>${e}<m:sub>${mr('i')}</m:sub></m:sSub>`, '{x}_{i}'],
      [
        `<m:sSubSup>${e}<m:sub>${mr('i')}</m:sub><m:sup>${mr('2')}</m:sup></m:sSubSup>`,
        '{x}_{i}^{2}',
      ],
      [`<m:acc><m:accPr><m:chr m:val="\u20D7"/></m:accPr>${e}</m:acc>`, '\\vec{x}'],
      [`<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${e}</m:bar>`, '\\overline{x}'],
      [
        `<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr>${e}</m:d>`,
        '\\left\\{x\\right.',
      ],
      [
        `<m:m><m:mr>${e}${e}</m:mr><m:mr>${e}${e}</m:mr></m:m>`,
        '\\begin{matrix}x & x \\\\ x & x\\end{matrix}',
      ],
      [`<m:limLow>${e}<m:lim>${mr('n')}</m:lim></m:limLow>`, '\\underset{n}{x}'],
      ['<m:r><m:rPr><m:sty m:val="p"/></m:rPr><m:t>sin</m:t></m:r>', '\\sin'],
    ];
    for (const [xml, tex] of cases) expect(ommlToTex(omml(xml))).toBe(tex);
  });

  it('writes sums, roots, scripts, marks and matrices', () => {
    const host = document.createElement('div');
    const write = (inner: string) => {
      host.innerHTML = `<math>${inner}</math>`;
      return mathToOmml(host.querySelector('math') as Element, (s) => s);
    };
    const back = (inner: string) => ommlToTex(omml(write(inner)));
    expect(back('<munderover><mo>∑</mo><mi>i</mi><mi>n</mi></munderover><mi>x</mi>')).toBe(
      '\\sum_{i}^{n} x',
    );
    expect(back('<msub><mo>∫</mo><mi>a</mi></msub><mi>x</mi>')).toBe('\\int_{a} x');
    expect(back('<mroot><mi>x</mi><mn>3</mn></mroot>')).toBe('\\sqrt[3]{x}');
    expect(back('<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>')).toBe('{x}_{i}^{2}');
    expect(back('<mover><mi>x</mi><mo>^</mo></mover>')).toBe('\\hat{x}');
    expect(back('<mi>sin</mi><mi>x</mi>')).toBe('\\sin x');
    expect(back('<mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr></mtable>')).toBe(
      '\\begin{matrix}a & b\\end{matrix}',
    );
  });

  it('writes MathML as Word equations', () => {
    const host = document.createElement('div');
    host.innerHTML =
      '<math><semantics><mrow><mfrac><mi>a</mi><msqrt><mi>b</mi></msqrt></mfrac></mrow><annotation>tex</annotation></semantics></math>';
    const xml = mathToOmml(host.querySelector('math') as Element, (s) => s);
    expect(xml).toMatch(/^<m:f><m:num>.*a.*<\/m:num><m:den><m:rad>.*b.*<\/m:rad><\/m:den><\/m:f>$/);
    expect(xml).not.toContain('tex');
  });
});

describe('Docx: in the editor', () => {
  it('is offered by the document menu once', () => {
    const ids = make()
      .items('document')
      .map((item) => item.id);
    expect(ids).toContain('export-docx');
    expect(ids).not.toContain('openDocx');
    const alone = make('', [Docx])
      .items('document')
      .map((item) => item.id);
    expect(alone).toContain('openDocx');
  });

  it('Import… takes Word files', async () => {
    const blob = await docx(p(r('from Word')));
    const editor = make();
    expect(await importFile(editor, new File([blob], 'A.DOCX'))).toBe(true);
    expect(editor.getText()).toBe('from Word');
    const onError = vi.fn();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await importFile(editor, new File(['nope'], 'b.docx'), { onError } as never)).toBe(
      false,
    );
    expect(editor.getText()).toBe('from Word');
  });

  it('downloads under the given name', async () => {
    let name = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    await downloadDocx(make('<p>a</p>'), 'report.docx');
    expect(name).toBe('report.docx');
  });
});
