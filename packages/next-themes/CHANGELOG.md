# Changelog

## [3.1.2](https://github.com/teispace/npm-packages/compare/next-themes-v3.1.1...next-themes-v3.1.2) (2026-12-26)


### Bug Fixes

* **next-maker:** require patched cross-spawn; update dependencies and publishing ([eea4220](https://github.com/teispace/npm-packages/commit/eea4220c6618d4ffe5e9daa9754bc93615e32777))


### Performance Improvements

* **next-themes:** cut what the browser downloads by more than a third ([6bdd77f](https://github.com/teispace/npm-packages/commit/6bdd77fadf7813ba2b32c470da5399086c8c8947))


### Miscellaneous Chores

* update workspace dependencies and the Playwright image ([8ffe2c7](https://github.com/teispace/npm-packages/commit/8ffe2c728894013cfd8bdb1704fc03fe8a417bb8))

## [3.1.1](https://github.com/teispace/npm-packages/compare/next-themes-v3.1.0...next-themes-v3.1.1) (2026-11-10)


### Bug Fixes

* **teieditor:** stop the toolbar's More mode looping at phone width; update dependencies ([#193](https://github.com/teispace/npm-packages/issues/193)) ([463d72d](https://github.com/teispace/npm-packages/commit/463d72da14a1102e308f7e33daca1d26e45b9605))

## [3.1.0](https://github.com/teispace/npm-packages/compare/next-themes-v3.0.2...next-themes-v3.1.0) (2026-10-22)


### Features

* **next-themes:** strict-CSP support, hash-allowable script and hydration fixes ([#188](https://github.com/teispace/npm-packages/issues/188)) ([40eec94](https://github.com/teispace/npm-packages/commit/40eec94836f8f6c7b855343aea25ac43583a9ddf))


### Miscellaneous Chores

* update workspace dependencies to latest ([#185](https://github.com/teispace/npm-packages/issues/185)) ([ab5d963](https://github.com/teispace/npm-packages/commit/ab5d9638568cc28ee0f48a3fc528aeb647ff0eab))

## [3.0.2](https://github.com/teispace/npm-packages/compare/next-themes-v3.0.1...next-themes-v3.0.2) (2026-09-06)


### Miscellaneous Chores

* move the workspace to Vitest 5 ([#180](https://github.com/teispace/npm-packages/issues/180)) ([3fdd98a](https://github.com/teispace/npm-packages/commit/3fdd98ae8b216aafd186f91a368ac543d256e5f6))

## [3.0.1](https://github.com/teispace/npm-packages/compare/next-themes-v3.0.0...next-themes-v3.0.1) (2026-09-05)


### ⚠ BREAKING CHANGES

* **next-maker:** compose projects from the starter manifest (next-maker 5) ([#156](https://github.com/teispace/npm-packages/issues/156))

### Features

* **next-maker:** compose projects from the starter manifest (next-maker 5) ([#156](https://github.com/teispace/npm-packages/issues/156)) ([8a279c3](https://github.com/teispace/npm-packages/commit/8a279c3693740ed6860de9c37873fbcb9a0d30b7))


### Bug Fixes

* **next-themes:** release the storage probe fix as 3.0.1 ([#161](https://github.com/teispace/npm-packages/issues/161)) ([7dbfde3](https://github.com/teispace/npm-packages/commit/7dbfde304736d51faafe409a8468716d4399014b))

## [3.0.0](https://github.com/teispace/npm-packages/compare/next-themes-v2.0.4...next-themes-v3.0.0) (2026-08-21)


### ⚠ BREAKING CHANGES

* **next-themes:** `createThemes()` no longer shares a context with other factories. Apps calling it once are unaffected; apps calling it more than once were relying on behaviour that served the wrong store. `main` has been removed from package.json because it pointed at an ESM file and misled CJS resolvers. Cookies now set `Secure` automatically on HTTPS — pass `cookieOptions={{ secure: false }}` to opt out. `sideEffects` is now `["*.css"]` rather than `false`, which had permitted bundlers to drop `import '@teispace/next-themes/tailwind.css'`. `engines.node` lowered to >=20.9.0.

### Features

* **next-themes:** isolate factory contexts and ship fine-grained entries ([81a94bf](https://github.com/teispace/npm-packages/commit/81a94bfdbdd63837c84e677d03cf3b0759135632))


### Bug Fixes

* make two new tests independent of the environment and the build order ([8f95e06](https://github.com/teispace/npm-packages/commit/8f95e060fcaa3c0cb6749fb341e81870b2c4cb81))

## [2.0.4](https://github.com/teispace/npm-packages/compare/next-themes-v2.0.3...next-themes-v2.0.4) (2026-06-28)


### Miscellaneous Chores

* dependency upgrades + next-maker template sync ([#107](https://github.com/teispace/npm-packages/issues/107)) ([34c8aa4](https://github.com/teispace/npm-packages/commit/34c8aa4fb87f6e1d112035492bdeb62538a9b435))

## [2.0.3](https://github.com/teispace/npm-packages/compare/next-themes-v2.0.2...next-themes-v2.0.3) (2026-06-20)


### Code Refactoring

* **next-themes:** centralize themed value resolution + wire coverage ([db6a97b](https://github.com/teispace/npm-packages/commit/db6a97b3d24bcb1184c3c6dd6884553ffe14b098))

## [2.0.2](https://github.com/teispace/npm-packages/compare/next-themes-v2.0.1...next-themes-v2.0.2) (2026-06-07)


### Miscellaneous Chores

* **deps:** bump dependencies to latest across all packages ([#101](https://github.com/teispace/npm-packages/issues/101)) ([bf53dc4](https://github.com/teispace/npm-packages/commit/bf53dc44df4c0bdedec6d1721a2ec6294af4168d))

## [2.0.1](https://github.com/teispace/npm-packages/compare/next-themes-v2.0.0...next-themes-v2.0.1) (2026-05-31)


### Miscellaneous Chores

* minify published dist and drop sourcemaps ([4c5a092](https://github.com/teispace/npm-packages/commit/4c5a092765c14b2397eaed1941ec609dbf4bce3b))

## [2.0.0](https://github.com/teispace/npm-packages/compare/next-themes-v1.0.0...next-themes-v2.0.0) (2026-05-31)


### ⚠ BREAKING CHANGES

* **next-themes:** removes resolveTheme/ResolveInput/ResolveOutput and the 3-arg resolveAdapter from the internal API surface; getServerSnapshot is now required on the ThemeStore contract; seeded SSR can surface a hydration mismatch for unresolved system themes (add suppressHydrationWarning or seed initialTheme).

### Features

* **next-themes:** optimize SSR, perf, and robustness; harvest upstream bug fixes ([06ff671](https://github.com/teispace/npm-packages/commit/06ff671ce7de767578fadbb8a82fda01e5ec02e2))

## [1.0.0](https://github.com/teispace/npm-packages/compare/next-themes-v0.5.0...next-themes-v1.0.0) (2026-05-31)


### ⚠ BREAKING CHANGES

* drops support for Node 20 and 21; requires Node >=22.12.0.

### Miscellaneous Chores

* upgrade all dependencies to latest ([#89](https://github.com/teispace/npm-packages/issues/89)) ([3e6e199](https://github.com/teispace/npm-packages/commit/3e6e1994cd82979c7acb07f6253ca1db9396e5ec))

## [0.5.0](https://github.com/teispace/npm-packages/compare/next-themes-v0.4.3...next-themes-v0.5.0) (2026-05-18)


### Features

* **next-themes:** sync getTheme(Request) overload for middleware ([#87](https://github.com/teispace/npm-packages/issues/87)) ([da2134a](https://github.com/teispace/npm-packages/commit/da2134a544a50305c9a80476ad95b6c7f6ee2b6b))

## [0.4.3](https://github.com/teispace/npm-packages/compare/next-themes-v0.4.2...next-themes-v0.4.3) (2026-05-18)


### Miscellaneous Chores

* upgrade deps to latest + publish with npm provenance ([#84](https://github.com/teispace/npm-packages/issues/84)) ([431fb27](https://github.com/teispace/npm-packages/commit/431fb27ed8e5e03024293da636fbd1277b34eaae))

## [0.4.2](https://github.com/teispace/npm-packages/compare/next-themes-v0.4.1...next-themes-v0.4.2) (2026-05-06)


### Bug Fixes

* **next-themes:** sync runtime props, validate cookies, harden hooks ([#68](https://github.com/teispace/npm-packages/issues/68)) ([05dc87c](https://github.com/teispace/npm-packages/commit/05dc87c5155d0919a1b179b8e7b842beebe65596))

## [0.4.1](https://github.com/teispace/npm-packages/compare/next-themes-v0.4.0...next-themes-v0.4.1) (2026-05-03)


### Documentation

* clarify useTheme() error handling and troubleshooting steps in README ([d0be2a8](https://github.com/teispace/npm-packages/commit/d0be2a8d9bb4178a5050c4376cf7e2bb29e8a855))

## [0.4.0](https://github.com/teispace/npm-packages/compare/next-themes-v0.3.2...next-themes-v0.4.0) (2026-05-02)


### Features

* enhance ThemeProvider and store with scriptProps and setTheme updater function support ([dd0e9a9](https://github.com/teispace/npm-packages/commit/dd0e9a92e5499de291bd1882af49ff2ad945878c))

## [0.3.2](https://github.com/teispace/npm-packages/compare/next-themes-v0.3.1...next-themes-v0.3.2) (2026-05-02)


### Miscellaneous Chores

* update react and react-dom dependencies to version ^19.2.5 ([9c119bf](https://github.com/teispace/npm-packages/commit/9c119bfd1444eff3761670e13f36c60fa9d6006f))

## [0.3.1](https://github.com/teispace/npm-packages/compare/next-themes-v0.3.0...next-themes-v0.3.1) (2026-05-02)


### Miscellaneous Chores

* update package versions and dependencies ([e4cf6a6](https://github.com/teispace/npm-packages/commit/e4cf6a65d6a2c5d1810b3e307f9a1e20eea126b3))

## [0.3.0](https://github.com/teispace/npm-packages/compare/next-themes-v0.2.1...next-themes-v0.3.0) (2026-05-02)


### Features

* enhance theme management with followSystem option and anti-FOUC improvements ([4689e3e](https://github.com/teispace/npm-packages/commit/4689e3e1642d5f1efc0dd5ac8adcc6d27370464d))

## [0.2.1](https://github.com/teispace/npm-packages/compare/next-themes-v0.2.0...next-themes-v0.2.1) (2026-04-26)


### Miscellaneous Chores

* **deps:** bump biome, commitlint, ora, vitest, types, tailwind ([245f464](https://github.com/teispace/npm-packages/commit/245f464ddca8163e549042ae3cfcab17aa09a7ed))

## [0.2.0](https://github.com/teispace/npm-packages/compare/next-themes-v0.1.0...next-themes-v0.2.0) (2026-04-23)


### Features

* add @teispace/next-themes package ([5681068](https://github.com/teispace/npm-packages/commit/5681068d1f3cfdc5bdf6d55a907586af15602344))
* add theme management system with view transitions and hooks ([e66bf24](https://github.com/teispace/npm-packages/commit/e66bf246e28a210b0fc0b1424937081c137240b9))


### Bug Fixes

* **ci:** unblock root test, switch next-themes to jsdom + polyfills ([fe973c1](https://github.com/teispace/npm-packages/commit/fe973c1793923ba53f8992a65a2033ec5970f6e6))
* **next-themes:** add next as devDep so type-check resolves /navigation and /headers ([715161b](https://github.com/teispace/npm-packages/commit/715161b70580c874942b34af45176671f85e7a20))
* **next-themes:** address Copilot review feedback ([3bf5d3b](https://github.com/teispace/npm-packages/commit/3bf5d3bece16d11de49216532f2b317fda489481))


### Miscellaneous Chores

* bump tooling to latest — vitest, typescript, next, biome ([5fc32ce](https://github.com/teispace/npm-packages/commit/5fc32ce8ab233f85bcb81e8c960707331f8394ae))
