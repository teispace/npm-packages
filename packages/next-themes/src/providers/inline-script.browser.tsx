import type { ResolvedStorageConfig, ThemeProviderProps } from './props';

/**
 * The browser's half of `#inline-script` (see `inline-script.tsx`).
 *
 * By the time this runs the server's script has already applied the theme, so
 * an empty element of the same type is all hydration needs to match.
 * `suppressHydrationWarning` covers the text and attributes that differ, and
 * React leaves them as the server sent them.
 */
export function renderInlineScript(
  props: ThemeProviderProps,
  _storage: ResolvedStorageConfig,
): React.JSX.Element | null {
  if (process.env.NODE_ENV !== 'production' && typeof document === 'undefined') {
    console.error(
      '[@teispace/next-themes] The browser build was loaded on a server, so the anti-flash script is missing. Give your server bundler the "node", "workerd", "worker" or "edge-light" export condition ahead of "browser".',
    );
  }
  return props.noScript ? null : (
    // biome-ignore lint/security/noDangerouslySetInnerHtml: always empty
    <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: '' }} />
  );
}
