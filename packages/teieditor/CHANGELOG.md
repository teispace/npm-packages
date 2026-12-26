# Changelog

## [5.1.0](https://github.com/teispace/npm-packages/compare/teieditor-v5.0.1...teieditor-v5.1.0) (2026-12-26)


### Features

* **teieditor:** import and export Word files ([58382af](https://github.com/teispace/npm-packages/commit/58382af84691850bf2bff28448f8449065b88e54))
* **teieditor:** move to Lexical 0.54 ([02e36f4](https://github.com/teispace/npm-packages/commit/02e36f4efe19536a507bb83734a10418c50bedf4))


### Bug Fixes

* **next-maker:** require patched cross-spawn; update dependencies and publishing ([eea4220](https://github.com/teispace/npm-packages/commit/eea4220c6618d4ffe5e9daa9754bc93615e32777))


### Miscellaneous Chores

* update workspace dependencies and the Playwright image ([8ffe2c7](https://github.com/teispace/npm-packages/commit/8ffe2c728894013cfd8bdb1704fc03fe8a417bb8))

## [5.0.1](https://github.com/teispace/npm-packages/compare/teieditor-v5.0.0...teieditor-v5.0.1) (2026-11-10)


### Bug Fixes

* **teieditor:** stop the toolbar's More mode looping at phone width; update dependencies ([#193](https://github.com/teispace/npm-packages/issues/193)) ([463d72d](https://github.com/teispace/npm-packages/commit/463d72da14a1102e308f7e33daca1d26e45b9605))

## [5.0.0](https://github.com/teispace/npm-packages/compare/teieditor-v4.0.1...teieditor-v5.0.0) (2026-10-22)


### ⚠ BREAKING CHANGES

* **teieditor:** teieditor 5.0 replaces the 4.x API entirely. There is no compatibility layer and no 4.x JSON support.

### Features

* **teieditor:** teieditor 5.0, rebuilt on Lexical 0.52 ([#191](https://github.com/teispace/npm-packages/issues/191)) ([aea3c2d](https://github.com/teispace/npm-packages/commit/aea3c2d3a755d4f1845a10c77ca5701e1b359057))


### Miscellaneous Chores

* update workspace dependencies to latest ([#185](https://github.com/teispace/npm-packages/issues/185)) ([ab5d963](https://github.com/teispace/npm-packages/commit/ab5d9638568cc28ee0f48a3fc528aeb647ff0eab))

## [4.0.1](https://github.com/teispace/npm-packages/compare/teieditor-v4.0.0...teieditor-v4.0.1) (2026-09-06)


### Miscellaneous Chores

* move the workspace to Vitest 5 ([#180](https://github.com/teispace/npm-packages/issues/180)) ([3fdd98a](https://github.com/teispace/npm-packages/commit/3fdd98ae8b216aafd186f91a368ac543d256e5f6))

## [4.0.0](https://github.com/teispace/npm-packages/compare/teieditor-v3.0.1...teieditor-v4.0.0) (2026-08-21)


### ⚠ BREAKING CHANGES

* **teieditor:** five keyboard shortcuts that never fired now do, so a conflicting user binding on those chords will be claimed by the built-in extensions. The word-count bar renders at the bottom instead of the top; opt out with `showWordCount={false}`. The `config` prop can no longer replace `extensions` or `editable` — it previously discarded the entire starter kit silently. `sideEffects` is now `["*.css"]` rather than `false`, which had permitted bundlers to drop `import '@teispace/teieditor/styles.css'`. `engines.node` lowered to >=20.9.0.

### Features

* **teieditor:** revive dead shortcuts, unblock collaboration, publish a registry ([1ed4585](https://github.com/teispace/npm-packages/commit/1ed4585ac3a64e708feb146f31328066b99ec103))


### Bug Fixes

* make two new tests independent of the environment and the build order ([8f95e06](https://github.com/teispace/npm-packages/commit/8f95e060fcaa3c0cb6749fb341e81870b2c4cb81))

## [3.0.1](https://github.com/teispace/npm-packages/compare/teieditor-v3.0.0...teieditor-v3.0.1) (2026-06-28)


### Miscellaneous Chores

* dependency upgrades + next-maker template sync ([#107](https://github.com/teispace/npm-packages/issues/107)) ([34c8aa4](https://github.com/teispace/npm-packages/commit/34c8aa4fb87f6e1d112035492bdeb62538a9b435))

## [3.0.0](https://github.com/teispace/npm-packages/compare/teieditor-v2.0.3...teieditor-v3.0.0) (2026-06-20)


### ⚠ BREAKING CHANGES

* **teieditor:** @lexical/html and @lexical/markdown are now required peer dependencies (previously marked optional), because the default editor's serialization/on-change/initial-value plugins import them eagerly. Installs that relied on them being optional must add them.

### Bug Fixes

* **teieditor:** secure plain-text import, wire shortcuts on core path, fix CLI version ([53912a8](https://github.com/teispace/npm-packages/commit/53912a81a6274fd5bb50c06a4cd761d29040cf70))

## [2.0.3](https://github.com/teispace/npm-packages/compare/teieditor-v2.0.2...teieditor-v2.0.3) (2026-06-07)


### Miscellaneous Chores

* **deps:** bump dependencies to latest across all packages ([#101](https://github.com/teispace/npm-packages/issues/101)) ([bf53dc4](https://github.com/teispace/npm-packages/commit/bf53dc44df4c0bdedec6d1721a2ec6294af4168d))

## [2.0.2](https://github.com/teispace/npm-packages/compare/teieditor-v2.0.1...teieditor-v2.0.2) (2026-05-31)


### Miscellaneous Chores

* minify published dist and drop sourcemaps ([4c5a092](https://github.com/teispace/npm-packages/commit/4c5a092765c14b2397eaed1941ec609dbf4bce3b))

## [2.0.1](https://github.com/teispace/npm-packages/compare/teieditor-v2.0.0...teieditor-v2.0.1) (2026-05-31)


### Bug Fixes

* **teieditor:** wire extension lifecycle, fix SSR import, dedupe image paste ([6b4ff78](https://github.com/teispace/npm-packages/commit/6b4ff78a20c7bb94f75e7b6664e29948bfdf01c3))

## [2.0.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.6...teieditor-v2.0.0) (2026-05-31)


### ⚠ BREAKING CHANGES

* drops support for Node 20 and 21; requires Node >=22.12.0.

### Miscellaneous Chores

* upgrade all dependencies to latest ([#89](https://github.com/teispace/npm-packages/issues/89)) ([3e6e199](https://github.com/teispace/npm-packages/commit/3e6e1994cd82979c7acb07f6253ca1db9396e5ec))

## [1.5.6](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.5...teieditor-v1.5.6) (2026-05-18)


### Miscellaneous Chores

* upgrade deps to latest + publish with npm provenance ([#84](https://github.com/teispace/npm-packages/issues/84)) ([431fb27](https://github.com/teispace/npm-packages/commit/431fb27ed8e5e03024293da636fbd1277b34eaae))

## [1.5.5](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.4...teieditor-v1.5.5) (2026-05-06)


### Miscellaneous Chores

* upgrade deps to latest and clean up workspace dep boundaries ([d5a2137](https://github.com/teispace/npm-packages/commit/d5a2137079de7db9becdeb3f27fbf00b1b7c1ba7))
* upgrade deps to latest and clean up workspace dep boundaries ([81e201c](https://github.com/teispace/npm-packages/commit/81e201c9f6c21b80fa37fd61ea0890d37181cd73))

## [1.5.4](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.3...teieditor-v1.5.4) (2026-05-02)


### Miscellaneous Chores

* update react and react-dom dependencies to version ^19.2.5 ([9c119bf](https://github.com/teispace/npm-packages/commit/9c119bfd1444eff3761670e13f36c60fa9d6006f))

## [1.5.3](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.2...teieditor-v1.5.3) (2026-05-02)


### Miscellaneous Chores

* update package versions and dependencies ([e4cf6a6](https://github.com/teispace/npm-packages/commit/e4cf6a65d6a2c5d1810b3e307f9a1e20eea126b3))

## [1.5.2](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.1...teieditor-v1.5.2) (2026-04-26)


### Miscellaneous Chores

* **deps:** bump biome, commitlint, ora, vitest, types, tailwind ([245f464](https://github.com/teispace/npm-packages/commit/245f464ddca8163e549042ae3cfcab17aa09a7ed))

## [1.5.1](https://github.com/teispace/npm-packages/compare/teieditor-v1.5.0...teieditor-v1.5.1) (2026-04-24)


### Bug Fixes

* **teieditor:** make all inserts work without a live selection ([f472a59](https://github.com/teispace/npm-packages/commit/f472a5957fea67fc4104920c759e217713e1092a))
* **teieditor:** restore editor focus on inserts, checklist rendering, floating UI polish ([ef13390](https://github.com/teispace/npm-packages/commit/ef13390af3b93d6a0f1c192bc6b3f7a040cfafb6))

## [1.5.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.4.0...teieditor-v1.5.0) (2026-04-23)


### Features

* **teieditor:** drop-in /react export, CLI overhaul, feature-parity pass ([adb3ce9](https://github.com/teispace/npm-packages/commit/adb3ce97129f6b284002a39b1981634802b11c3b))


### Bug Fixes

* **teieditor:** alias self-refs to source in vitest config ([fae9251](https://github.com/teispace/npm-packages/commit/fae925150464b6a5a63bc2e123bd9ecb1030a3e8))
* **teieditor:** clean up imports and improve formatting in context-menu, table-menu, insert-dropdown, and button components ([84a548c](https://github.com/teispace/npm-packages/commit/84a548cc99deec509b7c9221d15e7c33f21a95d4))

## [1.4.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.3.0...teieditor-v1.4.0) (2026-04-10)


### Features

* **teieditor:** refactor CLI test to use TypeScript and update dependencies ([5167836](https://github.com/teispace/npm-packages/commit/5167836b9cf72c02972d96337e11700abf55f01b))

## [1.3.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.2.0...teieditor-v1.3.0) (2026-04-10)


### Features

* add various plugins for enhanced editor functionality ([0f127ba](https://github.com/teispace/npm-packages/commit/0f127ba88a4b632c16d891e852eaf70301040058))

## [1.2.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.1.0...teieditor-v1.2.0) (2026-04-10)


### Features

* **teieditor:** complete UI rewrite with 46 extensions and 3 editor modes ([79cd4d6](https://github.com/teispace/npm-packages/commit/79cd4d626175cd96bf2a1e09c0da749c9968c52a))

## [1.1.0](https://github.com/teispace/npm-packages/compare/teieditor-v1.0.0...teieditor-v1.1.0) (2026-04-10)


### Features

* add toolbar component with formatting options and theme support ([113ad9e](https://github.com/teispace/npm-packages/commit/113ad9e729e6e9e815eddadd3dce563ea67b117d))

## [1.0.0](https://github.com/teispace/npm-packages/compare/teieditor-v0.1.121...teieditor-v1.0.0) (2026-04-10)

### Features

* **core:** Extension-based architecture with `createTeiEditor()`, `BaseExtension`, `TeiEditorProvider`
* **extensions:** 37 built-in extensions covering text formatting, blocks, lists, media, Notion-like UX, and advanced features
* **serialization:** Import/export in HTML, Markdown, JSON, and plain text with `serialize()` / `deserialize()` utilities
* **slash-commands:** Type `/` for a command palette with 17 built-in commands, fully extensible
* **bubble-menu:** Floating toolbar on text selection for quick formatting
* **drag-handle:** Block-level drag & drop reordering
* **image:** Upload, paste, drag & drop with configurable upload handler
* **table:** Full table support with insert/delete rows, columns, headers
* **embed:** YouTube (iframe), Twitter, and generic URL embeds
* **callout:** 5 variant alert blocks (info, warning, error, success, note)
* **toggle:** Collapsible content blocks
* **mention:** `@` trigger with async search and custom `MentionNode`
* **emoji:** `:` trigger with fuzzy search and 40+ built-in emojis
* **markdown:** Live shortcuts (`#` heading, `**bold**`, etc.) and import/export
* **find-replace:** `Ctrl+F` find & replace with match count
* **word-count:** Live word and character count
* **toc:** Auto-generated table of contents from headings with `useToc()` hook
* **math:** Block and inline math expressions with `MathNode`
* **cli:** `npx teieditor init/add/list` using commander, ora, picocolors
* **themes:** Tailwind CSS default theme with `tei-` prefixed classes and dark mode
* **tree-shaking:** 45 subpath exports, `sideEffects: false`, ESM-only output via tsup

### Breaking Changes

* Complete rewrite from scratch — not compatible with 0.1.x versions
* shadcn-style architecture: UI components are now copied to your project via CLI
* All Lexical packages are now peer dependencies (not bundled)
