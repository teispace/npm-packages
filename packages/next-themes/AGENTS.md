# @teispace/next-themes: notes for coding agents

Theme management for Next.js (13+) and React (18+). Full docs: `README.md` in this package.

## Set up

Next.js App Router, in `app/layout.tsx` (keep it a server component, no `'use client'`):

```tsx
import { ThemeProvider } from '@teispace/next-themes';

<html lang="en" suppressHydrationWarning>
  <body>
    <ThemeProvider attribute="class">{children}</ThemeProvider>
  </body>
</html>
```

Anywhere else (Vite, Remix, plain React): import from `@teispace/next-themes/client`. The API is the same.

## Rules

- `<html>` needs `suppressHydrationWarning`: the inline script sets the theme before React hydrates.
- `attribute` defaults to `'data-theme'`. Tailwind and shadcn/ui setups that use a `.dark` class need `attribute="class"`.
- `theme` is the selection and can be `'system'`. Use `resolvedTheme` to decide what to render or toggle:
  `setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')`.
- Storage defaults to `'hybrid'` (cookie plus localStorage). Use `storage="local"` for the behaviour of `next-themes`.
- To render theme-dependent markup on the server, pass `initialTheme={(await getTheme()) ?? undefined}` with `getTheme` from `@teispace/next-themes/server`. It reads cookies, so skip it in a layout under `cacheComponents`; the script still prevents the flash.
- Prefer CSS to `useTheme()` for theme-dependent styles: it needs no JavaScript and cannot mismatch.
- Strict CSP: pass `nonce` to the provider, or add `getThemeScriptHash()` from `/server` to `script-src`. The hash is the same for every configuration.
- More than two themes: `createThemes({ themes: ['light', 'dark', 'sepia'] as const })` returns a typed provider and hooks. Use those, not the top-level `useTheme`.
- A leaf component that only needs the hook can import `@teispace/next-themes/hooks/use-theme` (0.3 KB).

## Migrating from next-themes

`npx jscodeshift --parser=tsx -t node_modules/@teispace/next-themes/codemod/from-next-themes.cjs src/`
