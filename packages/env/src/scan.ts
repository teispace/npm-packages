/**
 * Finding secret values where they must not be: in the files a build sends to
 * browsers, or in what is about to be committed. Node only.
 *
 * It looks for the values themselves, so it catches every way one can leak: an
 * inlined `process.env`, a server object passed to a client component, a config
 * file bundled by mistake. A value is never printed, only its variable's name.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isSecretValue } from './errors.js';
import { loadEnv } from './load.js';
import { secretTexts } from './redact.js';

/** Prefixes whose variables are meant for the browser. */
const PUBLIC_NAME =
  /^(NEXT_PUBLIC_|VITE_|PUBLIC_|NUXT_PUBLIC_|EXPO_PUBLIC_|REACT_APP_|GATSBY_|STORYBOOK_)/;

export interface Secret {
  readonly name: string;
  /** Every form it could appear in. */
  readonly needles: readonly Buffer[];
}

export interface Leak {
  readonly name: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

export interface SecretSource {
  /** Pairs from env files and the environment; a name may repeat. */
  readonly values: Iterable<readonly [name: string, value: string | undefined]>;
  /** Explicit `.secret()` / `.public()` flags. */
  readonly flags?: Readonly<Record<string, boolean | undefined>>;
  /** Shorter values are ignored: they turn up by chance. Default 8. */
  readonly minLength?: number;
}

/** The env files of a folder: `.env`, `.env.local`, `.env.production`… but no examples. */
export function envFiles(cwd: string): { real: string[]; examples: string[] } {
  const all = readdirSync(cwd, { withFileTypes: true })
    .filter((item) => !item.isDirectory() && /^\.env(\..+)?$/.test(item.name))
    .map((item) => item.name);
  const isExample = (name: string) => /\.(example|sample|template|dist)$/.test(name);
  return { real: all.filter((n) => !isExample(n)), examples: all.filter(isExample) };
}

/** The values of one env file, with references to its own variables filled in. */
export function readEnvFile(file: string): [string, string | undefined][] {
  return Object.entries(loadEnv({ cwd: '/', files: [file], processEnv: {} }));
}

/** Which of the values are secret, in every form worth looking for. */
export function collectSecrets({ values, flags = {}, minLength = 8 }: SecretSource): Secret[] {
  const pairs = [...values].filter((pair): pair is [string, string] => !!pair[1]);
  // A value that is public under another name gives nothing away.
  const known = new Set(pairs.filter(([name]) => PUBLIC_NAME.test(name)).map(([, value]) => value));
  const found = new Map<string, Set<string>>();
  for (const [name, value] of pairs) {
    if (known.has(value) || (PUBLIC_NAME.test(name) && flags[name] !== true)) continue;
    if (!isSecretValue(name, value, flags[name])) continue;
    const texts = found.get(name) ?? new Set();
    found.set(name, texts);
    for (const text of secretTexts({ [name]: value }, { include: [name], minLength })) {
      texts.add(text);
      texts.add(Buffer.from(text).toString('base64').replace(/=+$/, ''));
    }
  }
  return [...found]
    .filter(([, texts]) => texts.size > 0)
    .map(([name, texts]) => ({ name, needles: [...texts].map((text) => Buffer.from(text)) }));
}

/** Where the secrets appear in one file. Each is reported once per file. */
export function findLeaks(content: Buffer, file: string, secrets: readonly Secret[]): Leak[] {
  const leaks: Leak[] = [];
  for (const { name, needles } of secrets) {
    let at = -1;
    for (const needle of needles) {
      const index = content.indexOf(needle);
      if (index !== -1 && (at === -1 || index < at)) at = index;
    }
    if (at === -1) continue;
    const before = content.subarray(0, at).toString('latin1');
    leaks.push({
      name,
      file,
      line: before.split('\n').length,
      column: at - before.lastIndexOf('\n'),
    });
  }
  return leaks;
}

/** Next.js prerenders into `.next/server`; of that, only these reach a browser. */
const PRERENDERED = /\.(html|rsc|body|json)$/;

/** The places builds put what browsers download, relative to the project. */
const BUILDS: readonly (readonly [path: string, only?: RegExp])[] = [
  ['.next/static'],
  ['.next/server/app', PRERENDERED],
  ['.next/server/pages', PRERENDERED],
  ['out'],
  ['dist'],
  ['build'],
  ['.output/public'],
  ['.svelte-kit/output/client'],
];

/** Compressed copies hold nothing readable; the originals are next to them. */
const SKIPPED = /\.(gz|br|zst|png|jpe?g|gif|webp|avif|ico|woff2?|mp4|webm)$/i;

/** Every file worth reading under `path`, or `path` itself. */
export function listFiles(path: string, only?: RegExp): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((item) => {
    const full = join(path, item.name);
    if (item.isDirectory()) {
      return item.name === 'node_modules' || item.name === '.git' ? [] : listFiles(full, only);
    }
    return item.isFile() && !SKIPPED.test(item.name) && (!only || only.test(item.name))
      ? [full]
      : [];
  });
}

/** The files of whatever builds exist in `cwd`, and where they were found. */
export function buildFiles(cwd: string): { files: string[]; paths: string[] } {
  const paths: string[] = [];
  const files = BUILDS.flatMap(([path, only]) => {
    const full = resolve(cwd, path);
    if (!statSync(full, { throwIfNoEntry: false })?.isDirectory()) return [];
    paths.push(path);
    return listFiles(full, only);
  });
  return { files, paths };
}

export function scanFiles(files: readonly string[], secrets: readonly Secret[]): Leak[] {
  return files.flatMap((file) => findLeaks(readFileSync(file), file, secrets));
}
