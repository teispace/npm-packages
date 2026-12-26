import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundle, licenceNotices } from '../build';
import pkg from '../package.json' with { type: 'json' };

const run = promisify(execFile);
let dir: string;
let result: Awaited<ReturnType<typeof bundle>>;

beforeAll(async () => {
  // Outside the repository, so nothing in its node_modules can be found by accident.
  dir = await mkdtemp(path.join(tmpdir(), 'next-maker-bundle-'));
  result = await bundle(path.join(dir, 'index.mjs'));
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('the published bundle', () => {
  it('needs nothing but Node', () => {
    expect(pkg).not.toHaveProperty('dependencies');
    const outside = Object.values(result.metafile.outputs)
      .flatMap((output) => output.imports)
      .filter(({ external }) => external)
      .map(({ path: name }) => name.replace(/^node:/, ''))
      .filter((name) => !builtinModules.includes(name));
    expect(outside).toEqual([]);
  });

  it('runs on its own', async () => {
    const cli = path.join(dir, 'index.mjs');
    const { stdout } = await run(process.execPath, [cli, '--version'], { cwd: dir });
    expect(stdout.trim()).toBe(pkg.version);
    const help = await run(process.execPath, [cli, 'init', '--help'], { cwd: dir });
    expect(help.stdout).toContain('--preset');
  });

  it('carries the licence of every package inside it', () => {
    const notices = licenceNotices(Object.keys(result.metafile.inputs));
    for (const name of ['commander', 'cross-spawn', 'degit', 'enquirer', 'ora', 'picocolors']) {
      expect(notices).toMatch(new RegExp(`^${name} \\d`, 'm'));
    }
    expect(notices).not.toContain('Licence: undefined');
  });
});
