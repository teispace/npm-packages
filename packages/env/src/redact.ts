/**
 * Keep secret values out of logs.
 *
 * `createRedactor(env)` returns a function that replaces every secret value of
 * `env` found in a text; `redactConsole(env)` puts it in front of `console`.
 * Secrets are chosen by the rules the error report uses: the variable's name,
 * or a URL that carries a password.
 */
import { hasUrlCredentials, isSecretKey, REDACTED } from './errors.js';

export interface RedactOptions {
  /** More variables to hide, for secrets their name does not give away. */
  include?: readonly string[];
  /** Variables to leave readable. */
  exclude?: readonly string[];
  /** Values shorter than this are left alone: they are part of ordinary words. Default 6. */
  minLength?: number;
}

/** The password of a URL, which leaks on its own just as well. */
function urlPassword(value: string): string[] {
  if (!hasUrlCredentials(value)) return [];
  const raw = /:\/\/[^/?#@\s]*?:([^/?#@\s]*)@/.exec(value)?.[1] ?? '';
  try {
    return [raw, decodeURIComponent(raw)];
  } catch {
    return [raw];
  }
}

/** Every text that would give away a secret of `env`, longest first. */
export function secretTexts(env: object, options: RedactOptions = {}): string[] {
  const { include = [], exclude = [], minLength = 6 } = options;
  const texts = new Set<string>();
  // Through `Object.entries`, so a client's leak guard is not asked for a server key.
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string' || exclude.includes(key)) continue;
    if (!include.includes(key) && !isSecretKey(key) && !hasUrlCredentials(value)) continue;
    for (const text of [value, ...urlPassword(value)]) {
      if (text.length < minLength) continue;
      texts.add(text);
      // As it looks inside JSON and inside a URL.
      texts.add(JSON.stringify(text).slice(1, -1));
      texts.add(encodeURIComponent(text));
    }
  }
  return [...texts].sort((a, b) => b.length - a.length);
}

/** A function that replaces the secrets of `env` in a text with `***`. */
export function createRedactor(env: object, options?: RedactOptions): (text: string) => string {
  const texts = secretTexts(env, options);
  return (text) => {
    let out = text;
    for (const secret of texts) out = out.replaceAll(secret, REDACTED);
    return out;
  };
}

const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;

/**
 * Hide the secrets of `env` in everything passed to `console`: texts, errors
 * with their stack and cause, and what plain objects, arrays, maps and sets
 * hold. Other objects are passed on as they are. Returns a function that puts
 * the console back.
 */
export function redactConsole(env: object, options?: RedactOptions): () => void {
  const redact = createRedactor(env, options);
  const target = console as unknown as Record<string, (...args: unknown[]) => void>;
  const originals = METHODS.map((name) => [name, target[name]] as const);
  for (const [name, original] of originals) {
    target[name] = (...args) =>
      original.apply(
        console,
        args.map((arg) => clean(arg, redact)),
      );
  }
  return () => {
    for (const [name, original] of originals) target[name] = original;
  };
}

/** `value` with its texts redacted. Copies only what changes; never the caller's object. */
function clean(value: unknown, redact: (text: string) => string, seen = new Map()): unknown {
  if (typeof value === 'string') return redact(value);
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return seen.get(value);
  const next = (inner: unknown) => clean(inner, redact, seen);

  if (value instanceof Error) {
    const copy = Object.create(Object.getPrototypeOf(value)) as Error;
    seen.set(value, copy);
    // `stack`, `message` and `cause` are own properties, and not enumerable.
    for (const key of Reflect.ownKeys(value)) {
      const old = Object.getOwnPropertyDescriptor(value, key) as PropertyDescriptor;
      Object.defineProperty(copy, key, {
        value: next((value as unknown as Record<PropertyKey, unknown>)[key]),
        enumerable: old.enumerable,
        configurable: true,
        writable: true,
      });
    }
    return copy;
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) copy.push(next(item));
    return copy;
  }
  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [key, item] of value) copy.set(next(key), next(item));
    return copy;
  }
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const item of value) copy.add(next(item));
    return copy;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const copy: Record<string, unknown> = Object.create(proto);
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) copy[key] = next(item);
  return copy;
}
