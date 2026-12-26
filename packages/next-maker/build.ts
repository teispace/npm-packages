import { chmodSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * The CLI as one file, dependencies included, so `npx` fetches one package.
 *
 * `sharp` is native and stays outside; the favicon command finds the
 * project's own copy at run time.
 */
export const bundle = (outfile: string) =>
  esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    banner: {
      // Bundled CommonJS packages call `require` for Node's own modules.
      js: "#!/usr/bin/env node\nimport{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
    },
    outfile,
    minify: true,
    treeShaking: true,
    target: 'node24', // matches engines.node
    sourcemap: false,
    legalComments: 'none', // every licence is in the notices file
    metafile: true,
  });

/** The licence of every package whose code is in the bundle, as those licences ask. */
export const licenceNotices = (inputs: string[]): string => {
  const packages = new Map<string, string>();
  for (const input of inputs) {
    const inPackage = /^(.*node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(input);
    if (inPackage) packages.set(path.resolve(root, inPackage[1]), inPackage[2]);
  }
  return [...packages]
    .map(([dir, name]) => {
      const { version, license } = JSON.parse(
        readFileSync(path.join(dir, 'package.json'), 'utf8'),
      ) as { version: string; license?: string };
      const file = readdirSync(dir).find((entry) => /^licen[cs]e/i.test(entry));
      const text = file ? readFileSync(path.join(dir, file), 'utf8').trim() : `Licence: ${license}`;
      return `${name} ${version}\n\n${text}\n`;
    })
    .sort()
    .join(`\n${'-'.repeat(72)}\n\n`);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.join(root, 'dist');
  // esbuild leaves what an earlier build wrote, and it would be published.
  if (existsSync(dist)) rmSync(dist, { recursive: true });
  const outfile = path.join(dist, 'index.js');
  const { metafile } = await bundle(outfile);
  writeFileSync(
    path.join(dist, 'THIRD_PARTY_LICENSES.txt'),
    licenceNotices(Object.keys(metafile.inputs)),
  );
  chmodSync(outfile, 0o755);
}
