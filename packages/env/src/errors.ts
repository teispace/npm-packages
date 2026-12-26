/**
 * Human-friendly, aggregated error formatting for `@teispace/env`.
 *
 * `defineEnv`/`createEnv` collect **every** failing variable into an
 * `EnvIssue[]` and hand them here to build the single grouped report that
 * gets attached to an {@link EnvValidationError}. The format is intentionally
 * scannable — one bullet per variable, the received value (redacted for
 * secrets), and the validator's expectation — because a developer staring at
 * a failed boot wants the whole list at once, not a first-error-only trace.
 *
 * Two robustness rules drive this module:
 *
 * 1. **Never print a secret.** A value is redacted to `"***"` when its
 *    validator declares `meta.secret`, or when the variable *name* matches the
 *    secret heuristic (`KEY`, `SECRET`, `TOKEN`, `PASS`, `PRIVATE`, `CREDENTIAL`,
 *    `AUTH`, `DSN`, `SALT`), or when the value is a URL carrying a password
 *    (`postgres://user:pass@host`). An explicit `meta.secret === false` always
 *    wins, so a var named `PUBLIC_API_KEY` can opt out. This keeps secrets out of CI logs, terminals, and crash reports.
 *
 * 2. **Zero dependencies, never crash.** We want colorized output like
 *    `picocolors` gives, but env ships with no runtime deps, so color is a
 *    handful of inline ANSI helpers gated on TTY + `NO_COLOR`. Every probe is
 *    wrapped so a weird runtime (Workers, Deno, a mocked `process`) can never
 *    turn formatting an error into a *second*, more confusing error.
 */

import type { EnvIssue } from './types.js';

// ---------------------------------------------------------------------------
// Secret redaction
// ---------------------------------------------------------------------------

/**
 * Variable-name heuristic for secrets. Matched case-insensitively against the
 * key so `DATABASE_PASSWORD`, `SMTP_PASS`, `STRIPE_SECRET`, `JWT_TOKEN`,
 * `API_KEY`, `PRIVATE_KEY`, `GOOGLE_CREDENTIALS`, `AUTH_SECRET` and
 * `SENTRY_DSN` are all redacted by default — even if the schema author forgot
 * to set `meta.secret`. Deliberately conservative: it errs toward hiding a
 * value rather than leaking one, so `BYPASS_CACHE` is hidden too.
 */
const SECRET_NAME_PATTERN = /KEY|SECRET|TOKEN|PASS|PRIVATE|CREDENTIAL|AUTH|DSN|SALT/i;

/**
 * A URL with a password in its userinfo — `postgres://app:hunter2@db/prod`.
 * Connection strings rarely have a secret-sounding name (`DATABASE_URL`,
 * `REDIS_URL`), so the value is checked as well as the name. A URL without
 * credentials still prints, which is what makes a typo in it debuggable.
 */
const URL_CREDENTIALS_PATTERN = /^\s*[a-z][a-z0-9+.-]*:\/\/[^/?#@\s]*:[^/?#@\s]*@/i;

/** The string shown in place of a redacted value. */
export const REDACTED = '***';

/**
 * Decide whether a variable's received value must be redacted.
 *
 * Precedence (most specific wins):
 *   1. An explicit `secret` flag from the validator's `meta` (true *or* false).
 *      `false` is an intentional opt-out for a public var with a scary name.
 *   2. Otherwise the name heuristic.
 */
export function isSecretKey(key: string, explicitSecret?: boolean): boolean {
  if (typeof explicitSecret === 'boolean') return explicitSecret;
  return SECRET_NAME_PATTERN.test(key);
}

/**
 * Whether a variable must be hidden, by its flag, its name or its value. An
 * explicit flag decides alone.
 */
export function isSecretValue(key: string, value: unknown, explicitSecret?: boolean): boolean {
  if (typeof explicitSecret === 'boolean') return explicitSecret;
  return isSecretKey(key) || (value !== undefined && hasUrlCredentials(String(value)));
}

/** Whether a value is a URL carrying a password, whatever its variable is called. */
export function hasUrlCredentials(value: string | undefined): boolean {
  return value !== undefined && URL_CREDENTIALS_PATTERN.test(value);
}

/**
 * Render the "received X" fragment for one issue, redacting secrets and making
 * absent/empty values legible. We never interpolate a raw secret value here —
 * redaction happens *before* the value is ever placed into a string.
 */
function renderReceived(received: string | undefined, redact: boolean): string {
  if (received === undefined) return 'received nothing (missing)';
  if (redact) return `received "${REDACTED}"`;
  if (received === '') return 'received an empty string';
  return `received "${received}"`;
}

/**
 * Matches a `received "<json-string-body>"` fragment that a coercer may have
 * inlined (e.g. `received "99999"`). The body is a JSON string allowing escaped
 * quotes, so values containing `"` are still fully captured. Used to redact ANY
 * inlined received value for a secret — including per-element values from
 * `e.array({ of: ... })`, whose element strings are NOT equal to the variable's
 * top-level `received` and so would otherwise survive a literal scrub.
 *
 * INVARIANT: every coercer that echoes the offending value MUST quote it (via
 * the `quote()` helper in `coercers.ts`), because this regex is the only
 * length-independent redaction pass. An unquoted `received ${value}` escapes it
 * and is only caught by the literal scrub, which deliberately skips short
 * values — so an unquoted echo of a short secret would leak.
 */
const RECEIVED_FRAGMENT_RE = /received "(?:[^"\\]|\\.)*"/g;

/**
 * Belt-and-suspenders secret scrubbing. A validator's message *should* be
 * value-light, but some built-in coercers embed the offending value (e.g.
 * `port()` → `received "99999"`, or an array's per-element `[1] ... received
 * "<elem>"`). If the variable is a secret we therefore (a) blanket-redact every
 * `received "…"` fragment, and (b) additionally scrub any literal occurrence of
 * the top-level received value — both bare and JSON-quoted — so a secret can
 * never leak through a validator's own wording. Returns the message unchanged
 * for non-secrets.
 */
function scrubSecretFromMessage(message: string, received: string, redact: boolean): string {
  if (!redact) return message;
  // (a) Redact any inlined `received "…"` fragment regardless of which value it
  // holds (top-level, array element, or a nested coercer's own wording). This
  // is the actual leak vector: it is the only place a coercer echoes the input.
  let out = message.replaceAll(RECEIVED_FRAGMENT_RE, `received "${REDACTED}"`);

  // (b) Belt-and-suspenders for any other literal occurrence of the raw value —
  // but ONLY for values long enough to be a real secret.
  //
  // A short value is a substring of the *expectation*, not just the input, and
  // blind replacement corrupted the message: with `e.int({ min: 10 })` and a
  // received value of `"1"`, `replaceAll("1", "***")` rewrote the bound `10`
  // into `***0`, so the report told the reader the minimum was `***0`. Likewise
  // a received `"a"` mangled the article in "Expected a string of length >= 8".
  // Anything that short is not a credential, and (a) has already covered the
  // echo, so the scrub is pure downside below the threshold.
  if (received.length >= MIN_SCRUBBABLE_SECRET_LENGTH) {
    const quoted = JSON.stringify(received); // e.g. "s3cr3t" with quotes
    out = out.replaceAll(quoted, `"${REDACTED}"`).replaceAll(received, REDACTED);
  }
  return out;
}

/**
 * Below this length a "secret" cannot be meaningfully distinguished from
 * ordinary words and digits inside a validator's own message, so the blanket
 * literal scrub in {@link scrubSecretFromMessage} is skipped. Six characters is
 * shorter than any credential worth protecting and long enough that incidental
 * collisions with message text are vanishingly unlikely.
 */
const MIN_SCRUBBABLE_SECRET_LENGTH = 6;

/** True when the message already states what was received (avoid a duplicate clause). */
function mentionsReceived(message: string): boolean {
  return /received|missing/i.test(message);
}

// ---------------------------------------------------------------------------
// Color — tiny, dependency-free, defensive
// ---------------------------------------------------------------------------

/**
 * Whether ANSI color should be emitted. Honors the `NO_COLOR` convention
 * (https://no-color.org), `FORCE_COLOR`, and otherwise requires stderr to be a
 * TTY. All access to `process` is guarded because env runs on runtimes where
 * `process` may be absent (browser bundles, Workers) or partial.
 */
function colorEnabled(): boolean {
  try {
    const proc = (globalThis as { process?: NodeJS.Process }).process;
    if (!proc?.env) return false;
    if (proc.env.NO_COLOR) return false;
    if (proc.env.FORCE_COLOR) return true;
    // stderr is where we print boot failures; a piped/redirected stream is not
    // a TTY and should stay plain so logs/CI artifacts aren't littered with
    // escape codes.
    const stderr = proc.stderr as { isTTY?: boolean } | undefined;
    return Boolean(stderr?.isTTY);
  } catch {
    return false;
  }
}

/** Wrap `text` in an ANSI SGR pair when color is enabled; otherwise pass through. */
function wrap(open: number, close: number, text: string, enabled: boolean): string {
  if (!enabled) return text;
  return `[${open}m${text}[${close}m`;
}

const paint = {
  red: (s: string, on: boolean) => wrap(31, 39, s, on),
  yellow: (s: string, on: boolean) => wrap(33, 39, s, on),
  bold: (s: string, on: boolean) => wrap(1, 22, s, on),
  dim: (s: string, on: boolean) => wrap(2, 22, s, on),
};

// ---------------------------------------------------------------------------
// Formatter
// ---------------------------------------------------------------------------

/** Per-key extra context the formatter needs but `EnvIssue` doesn't carry. */
export interface FormatEnvErrorsOptions {
  /**
   * Map of variable name → explicit `meta.secret` flag from its validator.
   * Absent entries fall back to the name heuristic. Lets a non-obviously-named
   * secret be redacted and an obviously-named public var opt out.
   */
  readonly secretFlags?: Readonly<Record<string, boolean | undefined>>;
  /** Force color on/off (mainly for tests); defaults to runtime detection. */
  readonly color?: boolean;
}

/**
 * Build the aggregated, redacted, optionally-colorized report for a set of
 * failing env vars. This is the real implementation behind
 * `EnvValidationError.format`; `defineEnv` passes the result as the error's
 * message so the class in `types.ts` stays a dumb data holder.
 *
 * Example output:
 *
 * ```text
 * ❌ Invalid environment variables:
 *
 *   • DATABASE_URL: Expected a valid URL, received "not-a-url"
 *   • PORT: Expected a port (1-65535), received "99999"
 *   • API_KEY: Required, but missing
 *
 * Fix these variables and restart.
 * ```
 */
export function formatEnvErrors(
  issues: ReadonlyArray<EnvIssue>,
  options: FormatEnvErrorsOptions = {},
): string {
  const on = options.color ?? colorEnabled();
  const secretFlags = options.secretFlags ?? {};

  const header = paint.bold(paint.red('❌ Invalid environment variables:', on), on);

  const lines = issues.map((issue) => {
    const redact = isSecretValue(issue.key, issue.received, secretFlags[issue.key]);
    // Join multiple refinement messages (e.g. min + regex) with "; " so each
    // variable stays on a single, scannable bullet line.
    const joined = issue.messages.length > 0 ? issue.messages.join('; ') : 'Invalid value';
    // Scrub any secret value the validator may have inlined, THEN decide whether
    // to append our own received clause.
    const detail = scrubSecretFromMessage(joined, issue.received ?? '', redact);
    // For secrets we want a visible "received \"***\"" signal that a value
    // existed but was hidden — even when the validator's own message was
    // value-light (e.g. "received length 16"). We skip the append only when the
    // scrubbed message ALREADY carries that exact redacted marker, so a secret
    // line never duplicates `received "***"`. For non-secrets we append only
    // when the message doesn't already state what was received.
    const alreadyRedactedClause = detail.includes(`received "${REDACTED}"`);
    const body = (redact ? alreadyRedactedClause : mentionsReceived(detail))
      ? detail
      : `${detail}, ${renderReceived(issue.received, redact)}`;
    const name = paint.yellow(issue.key, on);
    const line = `  ${paint.dim('•', on)} ${name}: ${body}`;
    // Surface the validator's `.describe()` text as a dimmed hint so the report
    // explains what the variable is *for*, not just what was wrong with it.
    if (issue.description) {
      return `${line}\n    ${paint.dim(`↳ ${issue.description}`, on)}`;
    }
    return line;
  });

  const footer = paint.dim('Fix these variables and restart.', on);

  return `${header}\n\n${lines.join('\n')}\n\n${footer}`;
}
