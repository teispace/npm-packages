/**
 * What a schema says about each variable, found by asking its validators rather
 * than by reading their insides, so Zod, Valibot and ArkType entries describe
 * themselves as well as `e.*` ones do.
 */
import { isSecretValue } from './errors.js';
import { toValidator } from './standard-schema.js';
import type { EnvSchema, SchemaEntry } from './types.js';

export type EnvGroup = 'server' | 'client' | 'shared' | 'schema';

export interface EnvVariable {
  readonly name: string;
  readonly group: EnvGroup;
  /** Whether production fails without it. */
  readonly required: boolean;
  readonly secret: boolean;
  /** The explicit `.secret()` / `.public()`, when there is one. */
  readonly flag?: boolean;
  /** Its text form, as an env file would hold it. Never set for a secret. */
  readonly default?: string;
  /** What a value must be, such as `a valid port (1-65535)`. */
  readonly expects?: string;
  readonly description?: string;
}

/** The part of the `defineEnv` / `createEnv` options that names variables. */
export interface EnvDefinition {
  readonly schema?: EnvSchema;
  readonly server?: EnvSchema;
  readonly client?: EnvSchema;
  readonly shared?: EnvSchema;
}

const GROUPS = ['schema', 'server', 'client', 'shared'] as const;

/** Every variable of a definition, in the order it was written. */
export function describeEnv(definition: EnvDefinition): EnvVariable[] {
  return GROUPS.flatMap((group) =>
    Object.entries(definition[group] ?? {}).map(([name, entry]) => describe(name, group, entry)),
  );
}

function describe(name: string, group: EnvGroup, entry: SchemaEntry): EnvVariable {
  const validator = toValidator(entry);
  // The result of a validator, or `undefined` where a user's refinement throws
  // on a value it did not expect.
  const ask = (raw: string | undefined) => {
    try {
      return validator.validate(raw, name);
    } catch {
      return undefined;
    }
  };

  // `.devDefault()` must not make a variable look optional.
  const absent = inProduction(() => ask(undefined));
  const fallback = absent?.ok ? toText(absent.value) : undefined;
  const secret = isSecretValue(name, fallback, validator.meta?.secret);

  // A value nothing but plain text accepts: the complaint says what is wanted.
  const refused = ask('\0');
  const expects = refused && !refused.ok ? wanted(refused.issues[0]) : undefined;

  return {
    name,
    group,
    required: !absent?.ok,
    secret,
    flag: validator.meta?.secret,
    default: secret ? undefined : fallback,
    expects,
    description: validator.meta?.description,
  };
}

function inProduction<T>(run: () => T): T {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (!env) return run();
  const before = env.NODE_ENV;
  env.NODE_ENV = 'production';
  try {
    return run();
  } finally {
    if (before === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = before;
  }
}

/** `Expected a valid URL, received "…"` → `a valid URL`. */
function wanted(message = ''): string | undefined {
  const text = message
    .replace(/,? *(but )?received.*$/is, '')
    .replace(/^(Invalid input: )?expected /i, '')
    .trim();
  return text || undefined;
}

function toText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) return value.join();
  if (typeof value === 'object' && !(value instanceof URL)) return JSON.stringify(value);
  return String(value);
}
