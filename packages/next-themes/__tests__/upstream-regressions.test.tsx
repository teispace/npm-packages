import { act, render } from '@testing-library/react';
import { Activity } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '../src/hooks/use-theme';
import { ThemeProvider } from '../src/providers/client';

/** Bugs reported against upstream next-themes that this package must not have. */

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  root.removeAttribute('data-theme');
  root.removeAttribute('class');
});

afterEach(() => {
  vi.restoreAllMocks();
});

function Probe() {
  return <output>{useTheme().resolvedTheme}</output>;
}

describe('upstream #375: stale theme after a hidden <Activity> is shown again', () => {
  it('picks up a theme stored while its effects were torn down', async () => {
    const app = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <ThemeProvider storage="local" defaultTheme="light" enableSystem={false}>
          <Probe />
        </ThemeProvider>
      </Activity>
    );
    const { rerender, container } = render(app('visible'));
    expect(root.getAttribute('data-theme')).toBe('light');

    rerender(app('hidden'));
    localStorage.setItem('theme', 'dark');
    rerender(app('visible'));
    await act(async () => {});

    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(container.querySelector('output')?.textContent).toBe('dark');
  });
});

describe('upstream #405: theme lost after a hydration error', () => {
  it('keeps the theme when React falls back to client rendering', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('theme', 'dark');
    const app = (text: string) => (
      <ThemeProvider storage="local" attribute="class" defaultTheme="light" enableSystem={false}>
        <p>{text}</p>
        <Probe />
      </ThemeProvider>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(app('server'));

    const recovered = vi.fn();
    await act(async () => {
      hydrateRoot(container, app('client'), { onRecoverableError: recovered });
    });
    expect(recovered).toHaveBeenCalled();
    expect(root.classList.contains('dark')).toBe(true);

    // Recovery at the document root rewrites <html>'s attributes as well.
    await act(async () => {
      root.className = 'app';
    });
    expect(root.className.split(' ').sort()).toEqual(['app', 'dark']);
    expect(container.querySelector('output')?.textContent).toBe('dark');
  });
});

describe('props removed at runtime', () => {
  it('returns to the stored theme when forcedTheme is dropped, not just set to undefined', () => {
    localStorage.setItem('theme', 'light');
    const { rerender } = render(<ThemeProvider storage="local" forcedTheme="dark" />);
    expect(root.getAttribute('data-theme')).toBe('dark');
    rerender(<ThemeProvider storage="local" />);
    expect(root.getAttribute('data-theme')).toBe('light');
  });
});
