/**
 * What an app ships for each way of using the package: the built entries
 * bundled for the browser the way an app's bundler would (minified,
 * tree-shaken, gzipped), without React and Next, which the app has anyway.
 * Fails when a case goes over its budget, or when the anti-flash script's text
 * finds its way back into a browser bundle or out of a server one.
 *
 *   yarn size          (after `yarn build`)
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = (path) => resolve(root, 'dist', path);

if (!existsSync(dist('index.js'))) {
  console.error('No build found: run `yarn build` first.');
  process.exit(1);
}

/** Each case is what an app would import; `budget` in gzipped bytes. */
const CASES = [
  {
    name: 'ThemeProvider + useTheme (Next.js)',
    code: `export { ThemeProvider, useTheme } from '${dist('index.js')}';`,
    budget: 4450,
  },
  {
    name: 'ThemeProvider + useTheme (/client)',
    code: `export { ThemeProvider, useTheme } from '${dist('client.js')}';`,
    budget: 4450,
  },
  {
    name: 'createThemes',
    code: `export { createThemes } from '${dist('index.js')}';`,
    budget: 5100,
  },
  {
    name: 'useTheme only',
    code: `export { useTheme } from '${dist('hooks/use-theme.js')}';`,
    budget: 320,
  },
];

async function bundle(code, platform) {
  const ENTRY = '\0size-entry';
  const build = await rolldown({
    input: ENTRY,
    cwd: root,
    platform,
    external: [/^react(-dom)?(\/|$)/, /^next(\/|$)/],
    // The repo maps `#inline-script` to source for type checking. Published
    // packages carry no tsconfig, so measure without it.
    tsconfig: false,
    plugins: [
      {
        name: 'size-entry',
        resolveId: (id) => (id === ENTRY ? id : null),
        load: (id) => (id === ENTRY ? code : null),
      },
    ],
    transform: { define: { 'process.env.NODE_ENV': '"production"' } },
    logLevel: 'silent',
  });
  const { output } = await build.generate({ format: 'esm', minify: true });
  await build.close();
  return output.map((chunk) => chunk.code ?? '').join('');
}

const hasScript = (code) => code.includes('document.currentScript');
let failed = false;

for (const { name, code, budget } of CASES) {
  const browser = await bundle(code, 'browser');
  const size = gzipSync(browser, { level: 9 }).length;
  const over = size > budget;
  const leaked = hasScript(browser);
  failed ||= over || leaked;
  console.log(
    `${over || leaked ? '✗' : '✓'} ${name.padEnd(36)} ${String(size).padStart(5)} / ${budget} B${leaked ? '  contains the inline script text' : ''}`,
  );
}

if (!hasScript(await bundle(CASES[0].code, 'node'))) {
  failed = true;
  console.log('✗ the server bundle has lost the inline script');
}

process.exit(failed ? 1 : 0);
