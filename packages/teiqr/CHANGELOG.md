# Changelog

## [0.4.2](https://github.com/teispace/npm-packages/compare/teiqr-v0.4.1...teiqr-v0.4.2) (2026-12-26)


### Features

* **teiqr:** encode up to ten times faster, write smaller PNGs, and draw JPEG logos ([5b28613](https://github.com/teispace/npm-packages/commit/5b28613f4ce4036d4215673031383cc9717d0e8b))


### Bug Fixes

* **next-maker:** require patched cross-spawn; update dependencies and publishing ([eea4220](https://github.com/teispace/npm-packages/commit/eea4220c6618d4ffe5e9daa9754bc93615e32777))


### Miscellaneous Chores

* update workspace dependencies and the Playwright image ([8ffe2c7](https://github.com/teispace/npm-packages/commit/8ffe2c728894013cfd8bdb1704fc03fe8a417bb8))

## [0.4.1](https://github.com/teispace/npm-packages/compare/teiqr-v0.4.0...teiqr-v0.4.1) (2026-11-10)


### Bug Fixes

* **teieditor:** stop the toolbar's More mode looping at phone width; update dependencies ([#193](https://github.com/teispace/npm-packages/issues/193)) ([463d72d](https://github.com/teispace/npm-packages/commit/463d72da14a1102e308f7e33daca1d26e45b9605))

## [0.4.0](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.7...teiqr-v0.4.0) (2026-10-22)


### Features

* **teiqr:** authenticator (otpauth) payloads and sensitive-field handling ([#189](https://github.com/teispace/npm-packages/issues/189)) ([0e6126b](https://github.com/teispace/npm-packages/commit/0e6126b14e9c259f861b356a46aa6a7d5a20a74a))


### Miscellaneous Chores

* update workspace dependencies to latest ([#185](https://github.com/teispace/npm-packages/issues/185)) ([ab5d963](https://github.com/teispace/npm-packages/commit/ab5d9638568cc28ee0f48a3fc528aeb647ff0eab))

## [0.3.7](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.6...teiqr-v0.3.7) (2026-09-06)


### Miscellaneous Chores

* move the workspace to Vitest 5 ([#180](https://github.com/teispace/npm-packages/issues/180)) ([3fdd98a](https://github.com/teispace/npm-packages/commit/3fdd98ae8b216aafd186f91a368ac543d256e5f6))

## [0.3.6](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.5...teiqr-v0.3.6) (2026-08-25)


### Features

* **teiqr:** read symbols captured through glass or off a mirror ([#152](https://github.com/teispace/npm-packages/issues/152)) ([7bf4af4](https://github.com/teispace/npm-packages/commit/7bf4af4b46d9d71af18253b79d5b8bab6b592b92))


### Documentation

* **teiqr:** document that all three symbologies read mirrored ([#154](https://github.com/teispace/npm-packages/issues/154)) ([e77adb9](https://github.com/teispace/npm-packages/commit/e77adb9c83acc86280709fbd7c90c5174a758695))

## [0.3.5](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.4...teiqr-v0.3.5) (2026-08-25)


### Documentation

* **teiqr:** quote the read rate against a denominator that means something ([#150](https://github.com/teispace/npm-packages/issues/150)) ([e2f9b0f](https://github.com/teispace/npm-packages/commit/e2f9b0fede299259bf04ddbf1cc648dfefb376b7))

## [0.3.4](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.3...teiqr-v0.3.4) (2026-08-25)


### Performance Improvements

* **teiqr:** derive luminance once per frame, and stop measuring the same angle twice ([#148](https://github.com/teispace/npm-packages/issues/148)) ([b152ad8](https://github.com/teispace/npm-packages/commit/b152ad814a56e476ffbd26a52d75ba2abef6d635))

## [0.3.3](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.2...teiqr-v0.3.3) (2026-08-25)


### Features

* **teiqr:** read a fifth more photographs by enlarging what is too small ([#146](https://github.com/teispace/npm-packages/issues/146)) ([96aa982](https://github.com/teispace/npm-packages/commit/96aa98247c7bc952fb9499ef1e274d97fc38ccca))

## [0.3.2](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.1...teiqr-v0.3.2) (2026-08-25)


### Performance Improvements

* **teiqr:** read half again as many real photographs, and faster ([#144](https://github.com/teispace/npm-packages/issues/144)) ([e791989](https://github.com/teispace/npm-packages/commit/e791989e900a88f86d636551970dd46ecc0c1075))

## [0.3.1](https://github.com/teispace/npm-packages/compare/teiqr-v0.3.0...teiqr-v0.3.1) (2026-08-25)


### Bug Fixes

* **teiqr:** rank finder triples by size as well as shape, and test a real photo ([#142](https://github.com/teispace/npm-packages/issues/142)) ([3a6801b](https://github.com/teispace/npm-packages/commit/3a6801bc6bb6a907f4f72108b5f0b258ac2d2249))

## [0.3.0](https://github.com/teispace/npm-packages/compare/teiqr-v0.2.0...teiqr-v0.3.0) (2026-08-25)


### ⚠ BREAKING CHANGES

* **teiqr:** refuse to build a payload whose required fields are missing ([#140](https://github.com/teispace/npm-packages/issues/140))

### Bug Fixes

* **teiqr:** refuse to build a payload whose required fields are missing ([#140](https://github.com/teispace/npm-packages/issues/140)) ([a166028](https://github.com/teispace/npm-packages/commit/a166028bf641777723be91e3b4dea4c4555b6021))

## [0.2.0](https://github.com/teispace/npm-packages/compare/teiqr-v0.1.0...teiqr-v0.2.0) (2026-08-25)


### ⚠ BREAKING CHANGES

* **teiqr:** refuse NaN and Infinity instead of writing them into output files ([#138](https://github.com/teispace/npm-packages/issues/138))

### Bug Fixes

* **teiqr:** refuse NaN and Infinity instead of writing them into output files ([#138](https://github.com/teispace/npm-packages/issues/138)) ([6656530](https://github.com/teispace/npm-packages/commit/6656530eb52596d65b4a24eb43d2abf2dfec5309))

## [0.1.0](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.12...teiqr-v0.1.0) (2026-08-25)


### ⚠ BREAKING CHANGES

* **teiqr:** stop reporting that a logo damages nothing when it damages plenty ([#136](https://github.com/teispace/npm-packages/issues/136))

### Bug Fixes

* **teiqr:** stop reporting that a logo damages nothing when it damages plenty ([#136](https://github.com/teispace/npm-packages/issues/136)) ([4c24160](https://github.com/teispace/npm-packages/commit/4c24160b328bdf894891605e97c4890ea74ff5aa))

## [0.0.12](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.11...teiqr-v0.0.12) (2026-08-25)


### Bug Fixes

* **teiqr:** stop a spurious camera error, and test what the scanner promises ([#134](https://github.com/teispace/npm-packages/issues/134)) ([0ab081c](https://github.com/teispace/npm-packages/commit/0ab081cf36d1187265948f1edaa1ce1a615f607c))

## [0.0.11](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.10...teiqr-v0.0.11) (2026-08-25)


### Tests

* **teiqr:** run the CLI examples from the README, and fix two that were wrong ([#132](https://github.com/teispace/npm-packages/issues/132)) ([caba122](https://github.com/teispace/npm-packages/commit/caba122f09052ce50d5dcc6c7579fd4d2195709e))

## [0.0.10](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.9...teiqr-v0.0.10) (2026-08-25)


### Bug Fixes

* **teiqr:** let the CLI scan JPEGs without an import nobody can add ([#130](https://github.com/teispace/npm-packages/issues/130)) ([0eb1a8d](https://github.com/teispace/npm-packages/commit/0eb1a8d4043b1bc7cb91e286bf3980235a6b6f2d))

## [0.0.9](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.8...teiqr-v0.0.9) (2026-08-25)


### Performance Improvements

* **teiqr:** skip zero rows and DC-only blocks in the JPEG inverse DCT ([#128](https://github.com/teispace/npm-packages/issues/128)) ([ecced58](https://github.com/teispace/npm-packages/commit/ecced58029bf017921c8cba9586fcebb44d3fd56))

## [0.0.8](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.7...teiqr-v0.0.8) (2026-08-25)


### Features

* **teiqr:** decode progressive JPEG ([#126](https://github.com/teispace/npm-packages/issues/126)) ([3620995](https://github.com/teispace/npm-packages/commit/3620995ee9bef5d4d39cd31631647d3cec873c57))

## [0.0.7](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.6...teiqr-v0.0.7) (2026-08-25)


### Features

* **teiqr:** decode baseline JPEG, opt-in via teiqr/jpeg ([#124](https://github.com/teispace/npm-packages/issues/124)) ([d3ff58a](https://github.com/teispace/npm-packages/commit/d3ff58a02666e2998db24edf8b199c73b8def26f))

## [0.0.6](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.5...teiqr-v0.0.6) (2026-08-25)


### ⚠ BREAKING CHANGES

* **teiqr:** decode the whole PNG colour model, not just what we emit ([#121](https://github.com/teispace/npm-packages/issues/121))

### Features

* **teiqr:** decode the whole PNG colour model, not just what we emit ([#121](https://github.com/teispace/npm-packages/issues/121)) ([daa4f8d](https://github.com/teispace/npm-packages/commit/daa4f8df90fbb279526a8279fb5c26570d93bbb4))


### Miscellaneous Chores

* **teiqr:** pin the next release to 0.0.6 ([863e200](https://github.com/teispace/npm-packages/commit/863e200eedc422fd8215b1da726b09f556368949))

## [0.0.5](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.4...teiqr-v0.0.5) (2026-08-25)


### Bug Fixes

* **teiqr:** repair clone field merging and backslash escaping, halve PNG cost ([#119](https://github.com/teispace/npm-packages/issues/119)) ([8981771](https://github.com/teispace/npm-packages/commit/8981771b226188c61e2db2f148738820f800f9f5))

## [0.0.4](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.3...teiqr-v0.0.4) (2026-08-25)


### ⚠ BREAKING CHANGES

* **teiqr:** binarize() takes a fourth options argument and now thresholds locally by default. Pass { global: true } for the previous behaviour.

### Bug Fixes

* **teiqr:** stop decodePng hanging on malformed input, threshold locally ([#117](https://github.com/teispace/npm-packages/issues/117)) ([8c849d7](https://github.com/teispace/npm-packages/commit/8c849d75a9cee8d0f7fa7f41eba1b9faab40d019))

## [0.0.3](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.2...teiqr-v0.0.3) (2026-08-25)


### Bug Fixes

* **teiqr:** scan all three symbologies from pixels, off-axis included ([#116](https://github.com/teispace/npm-packages/issues/116)) ([16ac2b2](https://github.com/teispace/npm-packages/commit/16ac2b213f0067fd48877c9a656b8fef414dea79))
* **teiqr:** unify segmentation across QR, Micro QR and rMQR ([#114](https://github.com/teispace/npm-packages/issues/114)) ([6b8ed34](https://github.com/teispace/npm-packages/commit/6b8ed346cf740a7a7c524149488fecc842c792fd))

## [0.0.2](https://github.com/teispace/npm-packages/compare/teiqr-v0.0.1...teiqr-v0.0.2) (2026-08-25)


### Documentation

* **teiqr:** make the README about teiqr, not about other packages ([e07b4de](https://github.com/teispace/npm-packages/commit/e07b4de8f9b427bc9fb4ff296a40e18f76560e5a))

## 0.0.1 (2026-08-25)


### Features

* **teiqr:** add a command-line interface ([8d8ec21](https://github.com/teispace/npm-packages/commit/8d8ec21a9b3e33bf4a119c68387098bcd6bab356))
* **teiqr:** add a complete, zero-dependency QR toolkit ([61637da](https://github.com/teispace/npm-packages/commit/61637da2da37a20201c328643f19f0a2f5c0d967))
* **teiqr:** add Micro QR encoding, verified against an independent implementation ([14d6dcf](https://github.com/teispace/npm-packages/commit/14d6dcf83f63df58de5f1fa84e577dc099ae2e35))
* **teiqr:** add PDF, EPS, ZIP and CSV batch export ([bfe74c9](https://github.com/teispace/npm-packages/commit/bfe74c91e122e86b6383d1c5dca747e049ee64d8))
* **teiqr:** add React components and a camera scanner hook ([94336ba](https://github.com/teispace/npm-packages/commit/94336baeda0d1ac04407b072b1100737d884f0ca))
* **teiqr:** add rMQR encoding for rectangular symbols ([2e38ae4](https://github.com/teispace/npm-packages/commit/2e38ae49e8640a40078a93c6243cb6920fef7bde))
* **teiqr:** add the teiqr QR toolkit ([e62d172](https://github.com/teispace/npm-packages/commit/e62d172595d8787d9d05184038d4131ba2be380b))
* **teiqr:** decode Micro QR and rMQR symbols ([b575633](https://github.com/teispace/npm-packages/commit/b5756333ed97dc9e773d4e901743dc36d427539a))


### Bug Fixes

* **teiqr:** keep the CLI split test cheap and re-baseline coverage floors ([c32e652](https://github.com/teispace/npm-packages/commit/c32e6527bb28e2b086ea2de63a215051dfa28999))


### Documentation

* **teiqr:** state the release status in the README ([f005a6a](https://github.com/teispace/npm-packages/commit/f005a6af5a5ad1d5312607bbcd6c0898fc0cfd7f))
