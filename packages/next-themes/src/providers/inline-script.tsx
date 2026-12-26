import { getScriptConfig, THEME_SCRIPT, THEME_SCRIPT_ATTRIBUTE } from '../core/script';
import { type ResolvedStorageConfig, resolveProps, type ThemeProviderProps } from './props';

/**
 * Render the anti-FOUC `<script>` for a provider.
 *
 * Only the server's copy ever runs: the browser executes it out of the HTML,
 * and React never executes an inline script it renders on the client. So this
 * module is imported as `#inline-script`, which `package.json` resolves by
 * condition: servers get this file, browser bundles get
 * `inline-script.browser.tsx`, which does not carry the script text.
 */
export function renderInlineScript(
  props: ThemeProviderProps,
  storage: ResolvedStorageConfig,
): React.JSX.Element | null {
  if (props.noScript) return null;
  const p = resolveProps(props);
  const config = getScriptConfig({
    ...p,
    storageMode: storage.mode,
    storageKey: storage.key,
    cookieName: storage.cookieOptions?.name,
  });
  return (
    <script
      // Cloudflare Rocket Loader defers every script it does not see this
      // on, which turns the blocking anti-FOUC script into a flash.
      data-cfasync="false"
      // Browsers hide the nonce attribute after load, so the hydrated
      // attribute legitimately differs from the server HTML.
      suppressHydrationWarning
      {...props.scriptProps}
      {...{ [THEME_SCRIPT_ATTRIBUTE]: config }}
      nonce={props.nonce}
      // The text is constant; the configuration travels in the attribute
      // above. That is what lets one published hash allow it under a
      // hash-based CSP.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: anti-FOUC inline script
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}
