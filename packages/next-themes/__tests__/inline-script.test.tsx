import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEME_SCRIPT, THEME_SCRIPT_ATTRIBUTE } from '../src/core/script';
import { renderInlineScript as server } from '../src/providers/inline-script';
import { renderInlineScript as browser } from '../src/providers/inline-script.browser';
import { resolveStorageConfig, type ThemeProviderProps } from '../src/providers/props';

const render = (half: typeof server, props: ThemeProviderProps) =>
  half(props, resolveStorageConfig(props.storage, props.storageKey, props.cookieOptions));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('#inline-script', () => {
  it('hydrates the server element against the empty browser one without touching it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const props: ThemeProviderProps = { nonce: 'n', scriptProps: { 'data-extra': 'x' } };
    const container = document.createElement('div');
    container.innerHTML = renderToString(<div>{render(server, props)}</div>);

    const recoverable: unknown[] = [];
    await act(async () => {
      hydrateRoot(container, <div>{render(browser, props)}</div>, {
        onRecoverableError: (e) => recoverable.push(e),
      });
    });

    expect(recoverable).toEqual([]);
    expect(error).not.toHaveBeenCalled();
    const script = container.querySelector('script');
    expect(script?.textContent).toBe(THEME_SCRIPT);
    expect(script?.getAttribute('data-extra')).toBe('x');
    expect(script?.hasAttribute(THEME_SCRIPT_ATTRIBUTE)).toBe(true);
  });

  it('both halves render nothing with noScript', () => {
    expect(render(server, { noScript: true })).toBeNull();
    expect(render(browser, { noScript: true })).toBeNull();
  });

  it('gives the script the same defaults for an omitted prop and an explicit undefined', () => {
    const omitted = renderToString(render(server, {}));
    const explicit = renderToString(
      render(server, { themes: undefined, defaultTheme: undefined, attribute: undefined }),
    );
    expect(explicit).toBe(omitted);
  });

  it('says so when a server loads the browser half', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('document', undefined);
    try {
      render(browser, {});
    } finally {
      vi.unstubAllGlobals();
    }
    expect(error.mock.calls[0]?.[0]).toMatch(/anti-flash script is missing/);
  });
});
