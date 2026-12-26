import { createRequire } from 'node:module';
import path from 'node:path';
import type SharpModule from 'sharp';

type Sharp = typeof SharpModule;

export const SHARP_MISSING =
  'The favicon command needs the "sharp" image library. Next.js installs it with a project: ' +
  'run this inside one, or add it here first (npm install --save-dev sharp).';

let loaded: Sharp | undefined;

/**
 * `sharp`, from the project the command runs in.
 *
 * It is a native library of about 19 MB, and one command uses it. Next.js
 * depends on it already, so it is not a dependency of this package: `init` and
 * the generators would download it for nothing.
 *
 * Looked up from the project, then from its `next` (a strict layout such as
 * pnpm's only links it there), then from beside this CLI.
 */
export const loadSharp = (projectPath: string = process.cwd()): Sharp => {
  if (loaded) return loaded;
  const project = createRequire(path.join(projectPath, 'package.json'));
  const lookups = [
    () => project,
    () => createRequire(project.resolve('next/package.json')),
    () => createRequire(import.meta.url),
  ];
  for (const lookup of lookups) {
    let require: NodeJS.Require;
    let file: string;
    try {
      require = lookup();
      file = require.resolve('sharp');
    } catch {
      continue;
    }
    // Outside the try: a copy that is there but fails to load has its own, useful message.
    loaded = require(file) as Sharp;
    return loaded;
  }
  throw new Error(SHARP_MISSING);
};
