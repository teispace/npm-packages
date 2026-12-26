/**
 * Coerce a raw theme value into something the library's contract guarantees:
 *   • `'system'` only when `enableSystem` is true.
 *   • Otherwise a concrete entry from `themes`.
 *   • Last-resort fallback: the first configured theme, or `'light'`.
 *
 * Callers compute `resolvedTheme` as `theme === 'system' ? systemTheme : theme`,
 * so a `'system'` result here only survives when the system theme can resolve
 * it — guaranteeing `resolvedTheme` is always concrete.
 */
export function normalizeSelection(
  raw: string | null | undefined,
  themes: string[],
  defaultTheme: string,
  enableSystem: boolean,
): string {
  const known = [raw, defaultTheme].find((t) => isKnownTheme(t, themes, enableSystem));
  return known ?? themes[0] ?? 'light';
}

/** Whether `theme` can be selected: a configured theme, or `'system'` when enabled. */
export function isKnownTheme(
  theme: string | null | undefined,
  themes: string[],
  enableSystem: boolean,
): theme is string {
  return !!theme && ((enableSystem && theme === 'system') || themes.includes(theme));
}
