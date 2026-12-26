import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let project: string;

const addPackage = async (dir: string, name: string, source: string): Promise<void> => {
  const at = path.join(dir, 'node_modules', name);
  await mkdir(at, { recursive: true });
  await writeFile(path.join(at, 'package.json'), JSON.stringify({ name, main: 'index.js' }));
  await writeFile(path.join(at, 'index.js'), source);
};

/** A fresh module each time: the loader keeps what it found. */
const load = async (): Promise<unknown> => {
  vi.resetModules();
  const { loadSharp } = await import('../../../src/services/favicon/sharp');
  return loadSharp(project);
};

beforeEach(async () => {
  project = await mkdtemp(path.join(tmpdir(), 'next-maker-sharp-'));
});
afterEach(() => rm(project, { recursive: true, force: true }));

describe('loadSharp', () => {
  it("uses the project's own copy first", async () => {
    await addPackage(project, 'sharp', "module.exports = 'project';");
    await addPackage(project, 'next', '');
    await addPackage(path.join(project, 'node_modules/next'), 'sharp', "module.exports = 'next';");
    expect(await load()).toBe('project');
  });

  it('finds the copy only `next` can see, as pnpm lays it out', async () => {
    await addPackage(project, 'next', '');
    await addPackage(path.join(project, 'node_modules/next'), 'sharp', "module.exports = 'next';");
    expect(await load()).toBe('next');
  });

  it("falls back to a copy beside the CLI, and passes on a broken copy's own error", async () => {
    expect(await load()).toBeTypeOf('function');
    await addPackage(project, 'sharp', "throw new Error('wrong platform');");
    await expect(load()).rejects.toThrow('wrong platform');
  });
});
