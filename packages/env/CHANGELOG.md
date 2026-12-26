# Changelog

## [1.1.0](https://github.com/teispace/npm-packages/compare/env-v1.0.3...env-v1.1.0) (2026-12-26)


### Features

* **env:** find leaked secrets, write .env.example, and hide secrets in logs ([c33f99f](https://github.com/teispace/npm-packages/commit/c33f99ff922aa11ab850ff63a0f943f9848a0a57))


### Bug Fixes

* **next-maker:** require patched cross-spawn; update dependencies and publishing ([eea4220](https://github.com/teispace/npm-packages/commit/eea4220c6618d4ffe5e9daa9754bc93615e32777))


### Miscellaneous Chores

* update workspace dependencies and the Playwright image ([8ffe2c7](https://github.com/teispace/npm-packages/commit/8ffe2c728894013cfd8bdb1704fc03fe8a417bb8))

## [1.0.3](https://github.com/teispace/npm-packages/compare/env-v1.0.2...env-v1.0.3) (2026-11-10)


### Bug Fixes

* **teieditor:** stop the toolbar's More mode looping at phone width; update dependencies ([#193](https://github.com/teispace/npm-packages/issues/193)) ([463d72d](https://github.com/teispace/npm-packages/commit/463d72da14a1102e308f7e33daca1d26e45b9605))

## [1.0.2](https://github.com/teispace/npm-packages/compare/env-v1.0.1...env-v1.0.2) (2026-10-22)


### Bug Fixes

* **env:** redact connection strings and more secret-shaped names ([#187](https://github.com/teispace/npm-packages/issues/187)) ([d519763](https://github.com/teispace/npm-packages/commit/d519763c1928f4ab6a159f5066255214d6f7f371))


### Miscellaneous Chores

* update workspace dependencies to latest ([#185](https://github.com/teispace/npm-packages/issues/185)) ([ab5d963](https://github.com/teispace/npm-packages/commit/ab5d9638568cc28ee0f48a3fc528aeb647ff0eab))

## [1.0.1](https://github.com/teispace/npm-packages/compare/env-v1.0.0...env-v1.0.1) (2026-09-06)


### Miscellaneous Chores

* move the workspace to Vitest 5 ([#180](https://github.com/teispace/npm-packages/issues/180)) ([3fdd98a](https://github.com/teispace/npm-packages/commit/3fdd98ae8b216aafd186f91a368ac543d256e5f6))

## [1.0.0](https://github.com/teispace/npm-packages/compare/env-v0.2.4...env-v1.0.0) (2026-08-21)


### ⚠ BREAKING CHANGES

* **env:** configurations that declared a variable in two groups, or a server variable carrying the client prefix, are now rejected at define time. `emptyStringAsUndefined: false` now behaves as documented, `e.string()` rejects the empty string (use `min: 0` to opt out), and the next/vite presets default `runtimeEnvStrict` to on. `sideEffects` is now an allow-list rather than `false`, which previously permitted bundlers to delete `import '@teispace/env/config'` outright and silently skip the .env cascade. `engines.node` lowered to >=20.9.0.

### Features

* **env:** harden validation and add cross-field, dev and strict ergonomics ([bdd57df](https://github.com/teispace/npm-packages/commit/bdd57dfe26cc86976e2312c9c6237987a0a0c675))

## [0.2.4](https://github.com/teispace/npm-packages/compare/env-v0.2.3...env-v0.2.4) (2026-06-28)


### Miscellaneous Chores

* dependency upgrades + next-maker template sync ([#107](https://github.com/teispace/npm-packages/issues/107)) ([34c8aa4](https://github.com/teispace/npm-packages/commit/34c8aa4fb87f6e1d112035492bdeb62538a9b435))

## [0.2.3](https://github.com/teispace/npm-packages/compare/env-v0.2.2...env-v0.2.3) (2026-06-20)


### Bug Fixes

* **env:** ship dual ESM + CJS so config loaders can require it ([21714c5](https://github.com/teispace/npm-packages/commit/21714c5f6afe68415c6f9f12a4429dae30dfdada))

## [0.2.2](https://github.com/teispace/npm-packages/compare/env-v0.2.1...env-v0.2.2) (2026-06-20)


### Bug Fixes

* **env:** harden coercers, validate structured JSON, surface descriptions ([06915d8](https://github.com/teispace/npm-packages/commit/06915d86313f41e7c2a4a0069e3b39601254c755))

## [0.2.1](https://github.com/teispace/npm-packages/compare/env-v0.2.0...env-v0.2.1) (2026-06-07)


### Miscellaneous Chores

* **deps:** bump dependencies to latest across all packages ([#101](https://github.com/teispace/npm-packages/issues/101)) ([bf53dc4](https://github.com/teispace/npm-packages/commit/bf53dc44df4c0bdedec6d1721a2ec6294af4168d))

## [0.2.0](https://github.com/teispace/npm-packages/compare/env-v0.1.0...env-v0.2.0) (2026-05-31)


### Features

* **env:** add @teispace/env — type-safe universal environment variables ([#96](https://github.com/teispace/npm-packages/issues/96)) ([30518a5](https://github.com/teispace/npm-packages/commit/30518a50cce3c06f4234e7a1bf7c5ee878c598e4))
