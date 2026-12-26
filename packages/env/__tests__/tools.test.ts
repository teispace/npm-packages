import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspect } from 'node:util';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createEnv, defineEnv, e, withMeta } from '../src';
import { describeEnv } from '../src/describe';
import { exampleNames, formatExample } from '../src/example';
import { parseEnv } from '../src/load';
import { neon, vercel } from '../src/platforms';
import { createRedactor, redactConsole } from '../src/redact';
import { buildFiles, collectSecrets, envFiles, findLeaks, scanFiles } from '../src/scan';

describe('parseEnv, where one bad line used to cost more than itself', () => {
  it('keeps the variables after a quote that never closes', () => {
    expect(parseEnv(`A='tis\nB=2\nC="x\nD=4`)).toEqual({ A: "'tis", B: '2', C: '"x', D: '4' });
  });

  it('reads the colon form and names with dashes, as dotenv does', () => {
    expect(parseEnv('A: 1\nMY-KEY=2\nURL=http://x\nnot a pair: at all')).toEqual({
      A: '1',
      'MY-KEY': '2',
      URL: 'http://x',
    });
  });

  it('keeps a # that no space precedes', () => {
    expect(parseEnv('A=ab#12\nB=ab #12\nC=ab\t#12')).toEqual({ A: 'ab#12', B: 'ab', C: 'ab' });
  });
});

describe('raw values that are not strings', () => {
  it('coerces booleans, numbers and parsed JSON', () => {
    const env = createEnv({
      schema: { DEV: e.boolean(), PORT: e.port(), CONFIG: e.json(), NONE: e.string().optional() },
    })({ DEV: true, PORT: 80, CONFIG: { a: [1] }, NONE: null });
    expect(env).toEqual({ DEV: true, PORT: 80, CONFIG: { a: [1] } });
  });

  it('hands them to a Standard Schema untouched', () => {
    const env = defineEnv({ schema: { DEV: z.boolean() }, runtimeEnv: { DEV: false } });
    expect(env.DEV).toBe(false);
  });
});

describe('coercers', () => {
  it('refuses an integer a number cannot hold', () => {
    const read = (ID: string) => defineEnv({ schema: { ID: e.int() }, runtimeEnv: { ID } });
    expect(() => read('9007199254740993')).toThrow(/hold exactly/);
    expect(read('9007199254740991').ID).toBe(9007199254740991);
  });

  it('matches a global regex the same way every time', () => {
    const entry = e.string({ regex: /^a/g });
    expect([1, 2, 3].map(() => entry.validate('abc', 'A').ok)).toEqual([true, true, true]);
  });

  it('withMeta passes emptyStringAsUndefined on', () => {
    expect(() =>
      defineEnv({
        schema: { A: withMeta(e.port().default(1), { description: 'x' }) },
        runtimeEnv: { A: '' },
        emptyStringAsUndefined: false,
      }),
    ).toThrow(/valid port/);
  });
});

describe('printing an env', () => {
  const env = defineEnv({
    schema: { API_KEY: e.string(), DB: e.url(), MINE: e.string().secret(), PORT: e.port() },
    runtimeEnv: { API_KEY: 'k-123456', DB: 'postgres://a:pw@h/d', MINE: 'm-123456', PORT: '80' },
  });

  it('hides the secrets and nothing else', () => {
    expect(inspect(env)).toBe("{ API_KEY: '***', DB: '***', MINE: '***', PORT: 80 }");
  });

  it('leaves reading, spreading and JSON alone', () => {
    expect(env.API_KEY).toBe('k-123456');
    expect(Reflect.ownKeys({ ...env })).toEqual(['API_KEY', 'DB', 'MINE', 'PORT']);
    expect(JSON.parse(JSON.stringify(env)).MINE).toBe('m-123456');
  });
});

describe('redact', () => {
  const env = {
    API_KEY: 'key"abc/123',
    DATABASE_URL: 'postgres://app:hunter%242pass@db/prod',
    NAME: 'public-name',
    PIN_KEY: '1234',
  };

  it('hides values, their JSON and URL forms, and the password alone', () => {
    const redact = createRedactor(env);
    expect(redact('a key"abc/123 b')).toBe('a *** b');
    expect(redact(JSON.stringify({ k: env.API_KEY }))).toBe('{"k":"***"}');
    expect(redact(`?k=${encodeURIComponent(env.API_KEY)}`)).toBe('?k=***');
    expect(redact('connect as hunter$2pass')).toBe('connect as ***');
    expect(redact('public-name 1234')).toBe('public-name 1234');
  });

  it('takes include and exclude', () => {
    const redact = createRedactor(env, { include: ['NAME'], exclude: ['API_KEY'] });
    expect(redact('public-name key"abc/123')).toBe('*** key"abc/123');
  });

  it('covers what console prints, without touching the caller’s objects', () => {
    const lines: unknown[][] = [];
    const original = console.log;
    console.log = (...args) => lines.push(args);
    const restore = redactConsole(env);
    const loop: Record<string, unknown> = { url: env.DATABASE_URL, at: new Date(0) };
    loop.self = loop;
    const error = new TypeError(`bad ${env.API_KEY}`, { cause: new Error(env.DATABASE_URL) });
    console.log('x', loop, [env.API_KEY], new Map([['k', env.API_KEY]]), new Set([env.API_KEY]));
    console.log(error);
    restore();
    console.log('key"abc/123');
    console.log = original;

    const [, object, list, map, set] = lines[0] as [
      string,
      typeof loop,
      string[],
      Map<string, string>,
      Set<string>,
    ];
    expect(object.url).toBe('***');
    expect(object.self).toBe(object);
    expect(object.at).toBe(loop.at);
    expect(loop.url).toBe(env.DATABASE_URL);
    expect([list[0], map.get('k'), [...set][0]]).toEqual(['***', '***', '***']);
    const printed = lines[1][0] as Error;
    expect(printed).toBeInstanceOf(TypeError);
    expect(printed.message).toBe('bad ***');
    expect(printed.stack).not.toContain('abc/123');
    expect((printed.cause as Error).message).toBe('***');
    expect(lines[2]).toEqual(['key"abc/123']);
  });
});

describe('describeEnv and the example file', () => {
  const variables = describeEnv({
    server: {
      DATABASE_URL: e.url().describe('Main database').devDefault('postgres://localhost/dev'),
      PORT: e.port().default(3000),
      GREETING: e.string().default('hello world'),
      SESSION_SECRET: e.string({ min: 32 }).default('do-not-print-me-in-an-example-file'),
      REGION: z.enum(['us', 'eu']).optional(),
      COUNT: z.coerce.number(),
      HOOK: v.pipe(v.string(), v.url()),
    },
    client: { NEXT_PUBLIC_X: e.boolean() },
  });

  it('writes what each variable needs, and no secret default', () => {
    const text = formatExample(variables);
    expect(text).toContain('# Main database\n# a valid URL, required\nDATABASE_URL=\n');
    expect(text).toContain('# a valid port (1-65535), has a default\n# PORT=3000\n');
    expect(text).toContain('# GREETING="hello world"\n');
    expect(text).toContain('# SESSION_SECRET=\n');
    expect(text).not.toContain('do-not-print');
    expect(text).toMatch(/optional\n# REGION=\n/);
    expect(text).toContain('# --- Sent to the browser ---');
    expect(exampleNames(text)).toEqual(variables.map(({ name }) => name));
  });

  it('reads back as an env file', () => {
    expect(Object.keys(parseEnv(formatExample(variables)))).toEqual([
      'DATABASE_URL',
      'COUNT',
      'HOOK',
      'NEXT_PUBLIC_X',
    ]);
  });
});

describe('platforms', () => {
  it('spread into a schema, typed and optional', () => {
    const env = defineEnv({
      schema: { ...vercel, A: e.port() },
      runtimeEnv: { A: '1', VERCEL: '1' },
    });
    const onVercel: boolean | undefined = env.VERCEL;
    expect(onVercel).toBe(true);
    expect(() => defineEnv({ schema: neon, runtimeEnv: {} })).toThrow(/DATABASE_URL/);
  });
});

describe('collectSecrets', () => {
  const names = (values: [string, string][], flags = {}) =>
    collectSecrets({ values, flags }).map((secret) => secret.name);

  it('picks secrets by name, value and flag', () => {
    const values: [string, string][] = [
      ['API_KEY', 'abcdefgh'],
      ['REDIS', 'redis://:longpassword@h'],
      ['PLAIN', 'nothing-special'],
      ['SHORT_KEY', 'abc'],
      ['NEXT_PUBLIC_KEY', 'public-key-1'],
    ];
    expect(names(values)).toEqual(['API_KEY', 'REDIS']);
    expect(names(values, { PLAIN: true, API_KEY: false })).toEqual(['REDIS', 'PLAIN']);
  });

  it('ignores a value that is public under another name', () => {
    expect(
      names([
        ['AUTH_URL', 'https://example.com'],
        ['NEXT_PUBLIC_URL', 'https://example.com'],
      ]),
    ).toEqual([]);
  });

  it('finds a base64 copy, and says where', () => {
    const secrets = collectSecrets({ values: [['API_KEY', 'abcdefgh1']] });
    const text = `one\ntwo ${Buffer.from('abcdefgh1').toString('base64')}`;
    expect(findLeaks(Buffer.from(text), 'f.js', secrets)).toEqual([
      { name: 'API_KEY', file: 'f.js', line: 2, column: 5 },
    ]);
  });
});

/** The command line, run from source: Node strips the types itself. */
const canRun = Number(process.versions.node.split('.')[0]) >= 24;

describe.runIf(canRun)('teispace-env', () => {
  let dir: string;
  const cli = join(import.meta.dirname, '../src/cli.ts');
  // Sources import each other as `.js`; this points Node at the `.ts` files.
  const loader = `data:text/javascript,${encodeURIComponent(`
    import { registerHooks } from 'node:module';
    registerHooks({ resolve(s, c, next) {
      if (s === '@teispace/env') return next(${JSON.stringify(new URL('../src/index.ts', import.meta.url).href)}, c);
      if (s.startsWith('.') && c.parentURL?.includes('/env/src/')) return next(s.replace(/\\.js$/, '.ts'), c);
      return next(s, c);
    } });`)}`;

  function write(name: string, text: string): void {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }

  function run(args: string[], env: Record<string, string> = {}) {
    const result = spawnSync(
      process.execPath,
      ['--no-warnings', '--import', loader, cli, ...args],
      { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } },
    );
    return { code: result.status, text: result.stdout + result.stderr };
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'teispace-env-'));
    write(
      'env.ts',
      `import { defineEnv, e } from '@teispace/env';
       export const env = defineEnv({ schema: { API_KEY: e.string(), PORT: e.port().default(1), INNER: e.string().secret().optional() } });`,
    );
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('check: loads the env files, reports, never prints a secret', () => {
    expect(run(['check', 'env.ts'])).toMatchObject({
      code: 1,
      text: expect.stringMatching(/API_KEY/),
    });
    write('.env', 'API_KEY=abcdefgh\nPORT=99999');
    const bad = run(['check', 'env.ts']);
    expect(bad.code).toBe(1);
    expect(bad.text).toContain('PORT');
    expect(bad.text).not.toContain('abcdefgh');
    write('.env', 'API_KEY=abcdefgh');
    expect(run(['check', 'env.ts'])).toEqual({ code: 0, text: '✓ 3 variables are valid.\n' });
  });

  it('example: writes, then only adds, and fails a check that differs', () => {
    expect(run(['example', 'env.ts', '--out', '.env.example']).code).toBe(0);
    expect(run(['example', 'env.ts', '--check', '.env.example']).code).toBe(0);
    write('.env.example', '# my note\nAPI_KEY=\nOLD=1\n');
    const check = run(['example', 'env.ts', '--check', '.env.example']);
    expect(check.code).toBe(1);
    expect(check.text).toMatch(/PORT, INNER[\s\S]*OLD/);
    expect(run(['example', 'env.ts', '--out', '.env.example']).code).toBe(0);
    const text = readFileSync(join(dir, '.env.example'), 'utf8');
    expect(text.startsWith('# my note\nAPI_KEY=\nOLD=1\n')).toBe(true);
    expect(exampleNames(text)).toEqual(['API_KEY', 'OLD', 'PORT', 'INNER']);
  });

  it('looks in what a build sends to browsers, and skips what it cannot read', () => {
    write('.env', '');
    write('.env.example', '');
    write('.next/static/a.js', 'x');
    write('.next/static/a.js.gz', 'x');
    write('.next/server/app/page.js', 'x');
    write('.next/server/app/a/index.rsc', 'abcdefgh1');
    write('dist/node_modules/x.js', 'x');
    expect(envFiles(dir)).toEqual({ real: ['.env'], examples: ['.env.example'] });
    const { files, paths } = buildFiles(dir);
    expect(paths).toEqual(['.next/static', '.next/server/app', 'dist']);
    expect(files.map((file) => file.slice(dir.length + 1))).toEqual([
      '.next/static/a.js',
      '.next/server/app/a/index.rsc',
    ]);
    const secrets = collectSecrets({ values: [['API_KEY', 'abcdefgh1']] });
    expect(scanFiles(files, secrets)).toMatchObject([{ name: 'API_KEY', line: 1, column: 1 }]);
  });

  it('scan: finds a value from an env file in the build', () => {
    write('.env.production', 'API_KEY=abcdefgh1\nINNER=plain-value');
    write('.next/static/a.js', 'x\ny("abcdefgh1")');
    write('.next/server/app/page.js', 'abcdefgh1');
    write('.next/server/app/index.html', 'plain-value');
    const plain = run(['scan']);
    expect(plain.code).toBe(1);
    expect(plain.text).toContain('API_KEY  .next/static/a.js:2:4');
    expect(plain.text).not.toMatch(/abcdefgh1|page\.js|INNER/);
    expect(run(['scan', '--schema', 'env.ts']).text).toContain(
      'INNER  .next/server/app/index.html',
    );
    expect(run(['scan', '--exclude', 'API_KEY', '--include', 'INNER', '.next/static']).code).toBe(
      0,
    );
  });

  it('scan: takes names from the example and values from the environment, as in CI', () => {
    write('.env.example', '# API_KEY=');
    write('dist/a.js', 'abcdefgh1');
    expect(run(['scan'], { API_KEY: 'abcdefgh1' }).code).toBe(1);
  });

  it('scan: says so when it has nothing to go by', () => {
    write('dist/a.js', 'x');
    expect(run(['scan'])).toMatchObject({
      code: 2,
      text: expect.stringMatching(/No secret values/),
    });
    write('.env', 'API_KEY=abcdefgh1');
    expect(run(['scan', 'nope']).code).toBe(2);
    rmSync(join(dir, 'dist'), { recursive: true });
    expect(run(['scan'])).toMatchObject({ code: 2, text: expect.stringMatching(/No build/) });
  });

  it('scan --staged: reads the staged text, not the file on disk', () => {
    // A git hook sets these, and they would point at the repository being committed.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
    );
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, env });
    git('init', '-q');
    write('.env', 'API_KEY=abcdefgh1');
    write('src/a.ts', 'const k = "abcdefgh1"');
    git('add', 'src/a.ts');
    write('src/a.ts', 'clean');
    expect(run(['scan', '--staged']).text).toContain('API_KEY  src/a.ts:1:12');
    git('add', 'src/a.ts');
    expect(run(['scan', '--staged']).code).toBe(0);
  });
});
