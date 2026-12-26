import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const DOC =
  '<h2>Plan</h2><p>Some <strong>bold</strong> and <a href="https://example.com/">a link</a></p>' +
  '<ul><li>one<ul><li>two</li></ul></li></ul>' +
  '<table><tbody><tr><td rowspan="2"><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td></tr></tbody></table>';

const run = (page: Page, name: 'downloadDocx' | 'openDocx') =>
  page.evaluate((command) => {
    const { editor } = (window as unknown as { __tei: { editor: unknown } }).__tei;
    (editor as { commands: Record<string, () => void> }).commands[command]?.();
  }, name);

test('a document goes to a Word file and comes back the same, under a strict CSP', async ({
  tei,
  page,
}) => {
  await tei.open({ content: DOC, flags: ['views', 'docx', 'table', 'image'] });
  const before = await tei.html();
  const download = page.waitForEvent('download');
  await run(page, 'downloadDocx');
  const file = await download;
  expect(file.suggestedFilename()).toBe('document.docx');
  const path = (await file.path()) as string;

  await tei.selectAll();
  await page.keyboard.press('Backspace');
  expect(await tei.html()).not.toBe(before);
  const chooser = page.waitForEvent('filechooser');
  await run(page, 'openDocx');
  // Playwright names a download by its id; the reader goes by what is in it.
  await (await chooser).setFiles(path);
  await expect(tei.content.locator('h2')).toHaveText('Plan');
  expect(await tei.html()).toBe(before);
  expect(await tei.problems()).toEqual([]);
});

test('an SVG picture is drawn as PNG, which every Word can show', async ({ tei, page }) => {
  await tei.open({
    content: '<img src="/photo.svg" alt="Photo">',
    flags: ['views', 'docx', 'table', 'image'],
  });
  const download = page.waitForEvent('download');
  await run(page, 'downloadDocx');
  const { readFile } = await import('node:fs/promises');
  const data = await readFile((await (await download).path()) as string);
  expect(data.includes('word/media/image1.png')).toBe(true);
  expect(await tei.problems()).toEqual([]);
});
