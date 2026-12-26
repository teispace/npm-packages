#!/usr/bin/env node
/**
 * `teispace-env`: check the environment, keep `.env.example` true, and look for
 * secrets in a build or a commit.
 *
 * Exit codes: 0 all good, 1 a problem was found, 2 it could not tell.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { describeEnv, type EnvDefinition, type EnvVariable } from './describe.js';
import { exampleNames, formatExample } from './example.js';
import { type CascadeOrder, loadEnv } from './load.js';
import {
  buildFiles,
  collectSecrets,
  envFiles,
  findLeaks,
  type Leak,
  listFiles,
  readEnvFile,
  scanFiles,
} from './scan.js';

const HELP = `teispace-env <command>

  check <env.ts>        Load the .env files, validate, and report every problem.
  example <env.ts>      Print a .env.example made from the schema.
  scan [paths…]         Look for secret values in what a build sends to browsers.

check
  --mode <name>         Which .env.<name> files to load. Default: NODE_ENV.
  --order <vite|next>   Which file wins. Default: next with a next.config, else vite.

example
  --out <file>          Write it there. An existing file is kept: only variables
                        it does not mention are added.
  --check <file>        Change nothing; fail when the file and the schema differ.

scan
  --staged              Look at what is staged for commit instead of a build.
  --schema <env.ts>     Honour the .secret() and .public() of this schema.
  --env-file <file>     Read values from here too. May repeat.
  --include <NAME>      Treat this variable as secret. May repeat.
  --exclude <NAME>      Treat this variable as public. May repeat.
  --min-length <n>      Ignore shorter values. Default 8.

Values come from the .env files in this folder and, for the variables those
files, their examples and the schema name, from the environment. They are never
printed.
`;

/** Something to tell the user and stop for; `code` 2 is "could not tell". */
class Stop extends Error {
  readonly code: number;
  constructor(message: string, code = 2) {
    super(message);
    this.code = code;
  }
}

const cwd = process.cwd();
const shown = (file: string) => relative(cwd, resolve(cwd, file)) || file;

/**
 * Import an env file and return the definitions it passed to `defineEnv` or
 * `createEnv`. `failure` is what importing threw: a failed validation, most
 * likely, by which time the definition is already known.
 */
async function importEnv(
  file: string,
): Promise<{ definitions: EnvDefinition[]; failure?: unknown }> {
  const full = resolve(cwd, file);
  if (!existsSync(full)) throw new Stop(`No such file: ${file}`);
  const definitions: EnvDefinition[] = [];
  const hook = Symbol.for('@teispace/env');
  const scope = globalThis as { [key: symbol]: unknown };
  scope[hook] = (definition: EnvDefinition) => definitions.push(definition);
  let failure: unknown;
  try {
    await import(pathToFileURL(full).href);
  } catch (error) {
    failure = error;
  } finally {
    delete scope[hook];
  }
  if (definitions.length === 0) {
    if (!failure) throw new Stop(`${file} calls neither defineEnv nor createEnv.`);
    const { code, message = String(failure) } = failure as { code?: string; message?: string };
    throw new Stop(
      code === 'ERR_UNKNOWN_FILE_EXTENSION'
        ? `This Node cannot import TypeScript. Use Node 22.18 or later, or a .js file.`
        : `Could not import ${file}: ${message}`,
    );
  }
  return { definitions, failure };
}

const variablesOf = async (file: string): Promise<EnvVariable[]> => {
  const { definitions } = await importEnv(file);
  // Two definitions may name one variable; the first speaks for it.
  const byName = new Map<string, EnvVariable>();
  for (const variable of definitions.flatMap(describeEnv)) {
    if (!byName.has(variable.name)) byName.set(variable.name, variable);
  }
  return [...byName.values()];
};

async function check(file: string, mode?: string, order?: string): Promise<string> {
  if (order && !['vite', 'next', 'bun'].includes(order)) {
    throw new Stop(`Unknown --order ${order}: use vite or next.`);
  }
  if (mode) (process.env as Record<string, string>).NODE_ENV = mode;
  const isNext = ['js', 'mjs', 'ts', 'mts'].some((ext) => existsSync(`next.config.${ext}`));
  loadEnv({ mode, order: (order as CascadeOrder | undefined) ?? (isNext ? 'next' : 'vite') });
  const { definitions, failure } = await importEnv(file);
  if (failure) throw new Stop((failure as Error).message ?? String(failure), 1);
  const count = definitions.flatMap(describeEnv).length;
  return `✓ ${count} ${count === 1 ? 'variable is' : 'variables are'} valid.`;
}

async function example(file: string, out?: string, compare?: string): Promise<string> {
  const variables = await variablesOf(file);
  const target = compare ?? out;
  if (!target) return formatExample(variables).trimEnd();

  const text = existsSync(target) ? readFileSync(target, 'utf8') : undefined;
  const named = new Set(exampleNames(text ?? ''));
  const missing = variables.filter(({ name }) => !named.has(name));
  const extra = [...named].filter((name) => !variables.some((v) => v.name === name));
  const extraNote = extra.length
    ? `\n${basename(target)} also names ${extra.join(', ')}, which the schema does not.`
    : '';

  if (compare) {
    if (missing.length + extra.length === 0) return `✓ ${compare} matches the schema.`;
    const lacks = missing.length
      ? `${compare} does not mention ${missing.map((v) => v.name).join(', ')}.`
      : '';
    throw new Stop(`✗ ${`${lacks}${extraNote}`.trim()}`, 1);
  }
  if (missing.length === 0) return `✓ ${target} is up to date.${extraNote}`;
  const added = formatExample(missing);
  writeFileSync(target, text ? `${text.trimEnd()}\n\n${added}` : added);
  return `✓ ${text ? `Added ${missing.map((v) => v.name).join(', ')} to` : 'Wrote'} ${target}.${extraNote}`;
}

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd, maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });

interface ScanOptions {
  staged?: boolean;
  schema?: string;
  files: string[];
  include: string[];
  exclude: string[];
  minLength: number;
}

async function scan(paths: string[], options: ScanOptions): Promise<string> {
  const { real, examples } = envFiles(cwd);
  const sources = [...real, ...options.files].map((file) => resolve(cwd, file));
  for (const file of sources) if (!existsSync(file)) throw new Stop(`No such file: ${file}`);

  const values = sources.flatMap(readEnvFile);
  const schema = options.schema ? await variablesOf(options.schema) : [];
  // CI has the real values in its environment and no .env file, so the names
  // come from whatever is committed.
  const names = new Set([
    ...values.map(([name]) => name),
    ...examples.flatMap((file) => exampleNames(readFileSync(resolve(cwd, file), 'utf8'))),
    ...schema.map(({ name }) => name),
    ...options.include,
  ]);
  for (const name of names) values.push([name, process.env[name]]);

  const flags = Object.fromEntries([
    ...schema.map(({ name, flag }) => [name, flag]),
    ...options.include.map((name) => [name, true]),
    ...options.exclude.map((name) => [name, false]),
  ]);
  const secrets = collectSecrets({ values, flags, minLength: options.minLength });
  if (secrets.length === 0) {
    throw new Stop(
      'No secret values to look for. Run this where the .env files are, or with the variables ' +
        'set and named in .env.example or --schema.',
    );
  }

  let leaks: Leak[];
  let where: string;
  if (options.staged) {
    // Paths come out relative to the top of the repository, as `git show` wants them.
    const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z')
      .toString()
      .split('\0')
      .filter(Boolean);
    leaks = files.flatMap((file) => findLeaks(git('show', `:${file}`), file, secrets));
    where = `${files.length} staged ${files.length === 1 ? 'file' : 'files'}`;
  } else {
    const missing = paths.find((path) => !existsSync(path));
    if (missing) throw new Stop(`No such file or folder: ${missing}`);
    const found = paths.length
      ? { paths, files: paths.flatMap((path) => listFiles(resolve(cwd, path))) }
      : buildFiles(cwd);
    if (found.files.length === 0) {
      throw new Stop('No build found. Build first, or name the folders to scan.');
    }
    leaks = scanFiles(
      found.files.filter((file) => !sources.includes(file)),
      secrets,
    ).map((leak) => ({ ...leak, file: shown(leak.file) }));
    where = `${found.files.length} files in ${found.paths.join(', ')}`;
  }

  const looked = `${secrets.length} ${secrets.length === 1 ? 'secret' : 'secrets'}, ${where}`;
  if (leaks.length === 0) return `✓ No secret found (${looked}).`;
  const lines = leaks.map((leak) => `  ${leak.name}  ${leak.file}:${leak.line}:${leak.column}`);
  throw new Stop(
    `✗ Secret values in files that should not have them (${looked}):\n\n${lines.join('\n')}\n\n` +
      'Remove them, and replace any secret that was already deployed or pushed. For a variable ' +
      'that is not secret, use .public() with --schema, or --exclude.',
    1,
  );
}

async function main(argv: string[]): Promise<string> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      mode: { type: 'string' },
      order: { type: 'string' },
      out: { type: 'string' },
      check: { type: 'string' },
      staged: { type: 'boolean' },
      schema: { type: 'string' },
      'env-file': { type: 'string', multiple: true, default: [] },
      include: { type: 'string', multiple: true, default: [] },
      exclude: { type: 'string', multiple: true, default: [] },
      'min-length': { type: 'string', default: '8' },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help || !command) return HELP.trimEnd();
  if (command === 'scan') {
    const minLength = Number(values['min-length']);
    if (!Number.isInteger(minLength) || minLength < 1) {
      throw new Stop('--min-length needs a whole number of 1 or more.');
    }
    return scan(rest, { ...values, files: values['env-file'], minLength });
  }
  if (command !== 'check' && command !== 'example') {
    throw new Stop(`Unknown command: ${command}\n\n${HELP}`);
  }
  if (rest.length !== 1) throw new Stop(`Name one env file: teispace-env ${command} src/env.ts`);
  return command === 'check'
    ? check(rest[0], values.mode, values.order)
    : example(rest[0], values.out, values.check);
}

main(process.argv.slice(2)).then(
  (text) => {
    console.log(text);
  },
  (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof Stop ? error.code : 2;
  },
);
