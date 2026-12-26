/**
 * What a browser downloads for each way of using the package: the built
 * entries bundled the way an app's bundler would (minified, tree-shaken,
 * gzipped). Fails when a case goes over its budget, or when Node-only code
 * finds its way in.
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
    name: 'defineEnv + e (preset)',
    code: `export { defineEnv, e } from '${dist('presets/next.js')}';`,
    budget: 4900,
  },
  {
    name: 'defineEnv + single coercers',
    code: `export { defineEnv, string, url } from '${dist('index.js')}';`,
    budget: 4050,
  },
  {
    name: 'defineEnv with your own validator',
    code: `export { defineEnv } from '${dist('index.js')}';`,
    budget: 3050,
  },
];

const ENTRY = '\0size-entry';
let failed = false;

for (const { name, code, budget } of CASES) {
  const build = await rolldown({
    input: ENTRY,
    cwd: root,
    platform: 'browser',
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
  const text = output.map((chunk) => chunk.code ?? '').join('');
  const size = gzipSync(text, { level: 9 }).length;
  const nodeOnly = /node:(fs|path|util|child_process)/.test(text);
  const bad = size > budget || nodeOnly;
  failed ||= bad;
  console.log(
    `${bad ? '✗' : '✓'} ${name.padEnd(36)} ${String(size).padStart(5)} / ${budget} B${nodeOnly ? '  contains Node-only code' : ''}`,
  );
}

process.exit(failed ? 1 : 0);
