# Changelog

## [1.8.7] - 2026-12-25

### Fixed
- The CSS clamp no longer sets the unprefixed `line-clamp`. Newer WebKit builds support it and drop the hidden lines from `scrollHeight`, so "Show more", `tooltip` and `onTruncateChange` stopped working and copying returned only the visible lines.
- Text that fits no longer gets a "Show more" button when the line height is tight (for example a 48px heading with `line-height: 1`). `useTruncation` is fixed too.
- `inlineToggle` leaves enough room for a button styled through a parent selector such as `.card button`.
- `onTruncateChange` no longer reports `false` and then `true` when `streaming` starts or ends in a JS mode.
- Overflow is measured again when only `className` or `style` changes, and in WebKit after a web font loads.
- JS modes no longer show an extra line at some fractional widths inside a CSS transform or `zoom`, or with `text-autospace` / `text-spacing-trim` set on the element.
- `bigint` children work in JS modes and in `tooltip` (React 19).

### Changed
- The label of the default toggle is not included when text is copied.
- The gzipped size is about 5 kB (was 4.5 kB).

## [1.8.6] - 2026-12-25

### Release Integrity
- Fix relative tarball path (`./release/$TARBALL`) and add `--ignore-scripts` for npm 11 OIDC Trusted Publishing with SLSA provenance.
- Add `npm audit` / `npm audit signatures` to CI and document releases in `RELEASING.md`.

## [1.8.5] - 2026-12-25

### Documentation
- Streamlined `README.md` for concise scannability.

## [1.8.4] - 2026-12-25

### Fixed
- Re-measure `inlineToggle && expandable` with the real `renderToggle` ref when `showToggle` transitions from `false` to `true`.
- Excluded source maps (`!dist/**/*.map`), added `publishConfig.access: "public"`, converted README links to absolute GitHub URLs, and simplified the comparison table.

## [1.8.3] - 2026-12-24

### Fixes
- **JS modes showed extra lines when mounted while the page was scaled to about 5% or less** (an entrance
  animation on `<body>` / `<html>` that starts at a tiny scale). The 1px rounding tolerance was then larger than a
  whole scaled line, and the result stayed after the animation. The tolerance is now at most half a line.

### Dev dependencies
- `@testing-library/jest-dom` 8.0.0; a plain `minimatch` override, so npm 10 accepts the lockfile (the build output
  is unchanged).

## [1.8.2] - 2026-12-23

### Fixes
- **JS modes over-truncated text containing emoji or other fallback-font glyphs.** With `line-height: normal`
  (the browser default) a line holding a glyph from a fallback font (color emoji, some CJK / Arabic glyphs) is
  taller than the reference line the probe measures, so it was counted as an extra line: `mode="middle"`
  `maxLines={1}` on `🎉 party-photos-….jpg` rendered only `...`, and `wordBoundary` / `inlineToggle` / `start`
  cut far earlier than needed. The probe now pins its line height to the measured single-line height (line
  height does not change where text wraps).
- **Tight line heights and large toggles collapsed JS-mode text to `...`.** The fit check compared the probe's
  `scrollHeight`, which also counts glyphs that stick out of a line box: with `line-height` around 0.8–1.1
  (depending on the font), or an `inlineToggle` whose font is larger than the text, every candidate looked too
  tall. The check now uses the probe's line-box height (`getBoundingClientRect`), in the same coordinate space
  as the measured line height. Under a page-level `zoom` or `transform: scale()` on `<html>` / `<body>`
  (rect sizes are scaled there, CSS lengths are not) the pinned line height is converted back to layout px and
  re-measured, so the line limit holds at any page zoom (1.8.1 showed one line too many at some zoom levels).
- **Overflowing text shown in full without a toggle.** With a tall inline toggle (padding, a 44px touch
  target) the "does the text fit" check allowed the toggle's line height for text that has no toggle, so text
  one line longer than `maxLines` was shown in full and the toggle hidden. It now uses the text line height.
- **JS modes slowed down super-linearly and could extend page scrolling.** The visually hidden full-text copy
  is absolutely positioned; without a positioned ancestor every copy belonged to the page's root containing
  block, so each probe layout revisited all of them (800 instances: about 2.7 s to mount, 5 s per resize in
  Chromium) and copies inside an `overflow: auto` list extended the page's scroll height. The copy now sits in
  a `position: relative` inline `<span>` wrapper (800 instances: under 0.2 s). **Markup change:** one extra
  `<span>` around `[data-ellipsis-full-text]`, only while JS truncation shortens the text; the root element's
  own styles, the first child (the `aria-hidden` shortened copy), copy/paste and screen-reader output are
  unchanged. If the Ellipsis element itself is `display: flex` / `grid` with a `gap`, the wrapper is an extra
  item and takes one more gap, so the text can wrap earlier; keep a JS-mode element a block (a flex or grid
  parent is not affected).

### Tooling
- ESLint 10.17.0, `@eslint/js` 10.0.1 and `globals` 17.15.0 (adopted together; config unchanged),
  `@rollup/plugin-commonjs` 29.1.2. All published more than 7 days ago; these tool updates leave the built `dist` byte-identical (the
  `dist` changes in this release come only from the fixes above).
- TypeScript 7 is not adopted: it ships no JavaScript compiler API, so `@rollup/plugin-typescript`, `ts-jest`
  and `typescript-eslint` cannot use it. Dependabot now ignores TypeScript majors and groups ESLint-family majors.
- `overrides`: the minimatch override now also excludes 11.0.8–11.0.9 (GHSA-3924-r96c-gp9w); the lockfile
  already resolved fixed versions.
- Lockfile: 15 transitive dev-only entries published less than 7 days before this release were re-resolved
  to versions published by 2026-12-16 (7-day cooldown). Development needs Node.js `^20.19 || ^22.13 || >= 24`
  (ESLint 10).

## [1.8.1] - 2026-12-22

### Fixes
- **JS modes crashed on hosts without `getClientRects`** (regression in 1.8.0): the new "JS modes need a block
  box" dev warning called `el.getClientRects()` unguarded, so `mode="middle" | "start"`, `wordBoundary` and
  `inlineToggle` threw `TypeError` on zero-size nodes of test renderers (`react-test-renderer` node mocks) and
  minimal DOM shims. The measurement is now skipped as in 1.7.0.

### Security & supply chain
- Release workflow: no dependency cache, `npm ci --ignore-scripts`, tag/version and "tag is on `main`" checks,
  the tarball is packed before tests run and its SHA-256 recorded, and a gated **npm trusted publishing** job
  (GitHub OIDC, protected `npm` environment, provenance, no npm token) publishes exactly that tarball (`next`
  dist-tag for prereleases; skips if the version already exists). The GitHub release is created only when
  publishing succeeded or was skipped. Publishing stays off until the maintainer configures the trusted
  publisher and sets `NPM_TRUSTED_PUBLISHING=true`; manual `npm publish` remains the documented fallback.
- Demo deployment split into a read-only build job and a deploy-only job (Pages / OIDC permissions no longer
  reach `npm ci` or the build).
- GitHub Actions upgraded to their Node 24 majors and pinned by SHA (checkout v7, setup-node v7,
  configure-pages v6, upload-pages-artifact v5, deploy-pages v5, action-gh-release v3); job timeouts; matrix
  values passed through `env`; `npm ci --ignore-scripts` in CI; the React smoke test installs without
  lifecycle scripts.
- Dependabot for npm and GitHub Actions with a 7-day cooldown.
- SECURITY.md: support policy, private vulnerability reporting first, release-integrity notes, and a note that a
  `dangerouslySetInnerHTML` you pass is forwarded unchanged.

### Tooling
- CI unit tests on Node 22, 24 and 26 (Node 20 reached end-of-life on 2026-04-30); consumer smoke on Node 18,
  24 and 26. `engines` is unchanged (`>= 18`).
- No dependency changes: `npm audit` 0 (prod and dev), OSV.dev 0 for every locked version. Available in-range
  updates (typescript-eslint 8.77.0 and four transitive patches) were all published less than a day ago and are
  left for Dependabot after the cooldown.

## [1.8.0] - 2026-12-22

### Fixes
- **React 16.14 / 17 ESM:** the ESM bundle imported the bare specifier `react/jsx-runtime`, which
  React 16/17 cannot resolve under Node ESM or webpack `.mjs` (no `exports` map; `ERR_MODULE_NOT_FOUND`).
  Both bundles now use classic `React.createElement` and import only `react`. `scripts/verify-dist.mjs`
  guards the build, and CI smoke-tests the packed tarball with React 16.14, 17, 18 and 19.
- **JS modes on inline tags:** `mode="middle" | "start"`, `wordBoundary` and `inlineToggle` never truncated
  with `as="span"` (or `a`, `code`, `em`, …). An inline box reports zero sizes and is not observed by
  `ResizeObserver`.
- **Copy / paste of JS-truncated text** returned the shortened and the full string glued together. The
  visible shortened copy is now `user-select: none`, so a selection copies the full text exactly once.
  Screen-reader output is unchanged. Trade-off: you can no longer select *part* of the visible
  shortened string (a whole-element selection copies the full text).
- **Language-aware measurement:** the off-screen probe now copies the nearest `lang`, including
  `lang=""` (unknown language), plus `text-wrap-style` and `hyphenate-character`. Direction was
  already copied as computed style. With `hyphens: auto` in a `lang="de"` block on an English page,
  `mode="start"` kept 28 of 53 fitting characters.
- **Performance:** array / element children (`{n} items`, Markdown trees) were re-measured with a forced
  synchronous layout on every parent render. Re-measurement now follows a content signature of text,
  fragments and host elements; it is computed only when overflow is measured. Children are always
  rendered as given. Component children (function/class, `memo`, `forwardRef`, `lazy`, context) can
  render new text with identical props (i18n, stores), so they are still re-measured on every render.
- **Performance:** web-font `loadingdone` re-measurements are coalesced to one `requestAnimationFrame` per
  instance and cancelled on unmount (they ran a synchronous measurement in every mounted instance).

### Behaviour changes (JS modes only)
- Inline tags (`span`, `a`, `code`, `em`, `strong`, `small`, `label`, `time`, `del`, `ins`, `output`, …) render
  with `display: block` in JS modes, because that combination could not truncate before. In running text
  (`<p>File: <Ellipsis as="span" mode="middle">…`) the element now starts on its own line. `inline-block`
  was tested in Chrome and rejected: it shrinks to the truncated text and never grows back. Your own
  `style.display` wins (e.g. `inline-block` with a fixed width).
- While collapsed, JS modes add `min-width: 0`, so flex and grid items can shrink below the full text
  (not when expanded, so the full text keeps its min-content width). Your own `style` wins.
  Inside a flex row use `flex: 1 1 0; min-width: 0` (or a width). An auto-width flex item, `inline-block` or
  `float` shrinks to the truncated text and does not grow back.

### Features
- **`data-expanded="true"`** on the element while expanded (controlled or uncontrolled), next to
  `data-truncated`. Passing `data-expanded` yourself overrides it.

### Docs, AI & tooling
- Migration guide with verified prop maps from `react-truncate`, `react-lines-ellipsis`,
  `react-truncate-markup` and `react-text-truncate` (GUIDE, `llms-full.txt`).
- AI SDK chat recipe (`status === 'streaming'`), troubleshooting entries for agents, corrected jsdom testing
  notes, refreshed comparison table (adds `react-show-more-text`, weekly downloads, December 2026).
- `examples/basic-usage.html` now loads the built package. It used to contain a stale hand-written copy
  of the component.
- CI: Node 18 + 24 consumer smoke job (React 16.14, 17, 18, 19); publint and attw; `npm ci` with a
  committed lockfile; actions pinned by SHA; the release workflow runs the checks first. Development
  (tests and build) needs Node >= 20: the patched jsdom parser `parse5@8` is ESM-only, and the build's
  `serialize-javascript` (via the terser plugin, since 1.7.0) needs the global `crypto`. The published
  package still supports Node >= 18, which the smoke job verifies.
- Dev-dependency advisories (parse5, glob, minimatch) fixed with `overrides` (`npm audit`: 0).
- Dev warnings read the literal `process.env.NODE_ENV` (replaced by bundlers) and stay silent when no
  `process` shim exists.
- The release workflow is split into a read-only `verify` job and a `release` job that alone gets
  `contents: write` (no install, no cache, `persist-credentials: false`).
- Bundles: ~4.41 kB ESM / ~4.39 kB CJS gzipped (budget 4.5 kB), up from 4.01 / 4.10 kB.

## [1.7.0] - 2026-12-21

### Fixes
- **Web fonts:** overflow is re-measured when `document.fonts` fires `loadingdone`, for both JS truncation and `useTruncation` / the CSS clamp. A font swap changes text metrics without necessarily resizing a clamped box, so `ResizeObserver` alone left a stale result (missing toggle, or text cut too short/long).
- **CSS transforms:** JS truncation (`mode="middle" | "start"`, `wordBoundary`, `inlineToggle`) measured the element with `getBoundingClientRect()`, which includes transforms. Content mounted inside a scaled container (e.g. a dialog animating from `scale(.9)`) stayed over-truncated because `ResizeObserver` does not fire on transform changes. The rect is now only used while it agrees with `offsetWidth`.

### Features
- **`toggleProps` for custom toggles:** `renderToggle` now also receives `toggleProps` (`type`, `onClick`, `aria-expanded`, and `aria-controls` for sibling toggles). Spread it on your `<button>` to get the same accessibility wiring as the default toggle.
- **`data-truncated="true"`** on the clamped element while collapsed content overflows — a styling/testing hook (fade masks etc.). Passing `data-truncated` yourself overrides it.

### Docs, AI & tooling
- Full TSDoc (`@default`, `@example`) on every export and prop.
- New `llms-full.txt` (exported as `react-text-ellipsis-clamp/llms-full.txt`): complete props table, rendered DOM, streaming semantics, recipes for chat UIs / agent logs, testing with jsdom, pitfalls.
- README comparison table vs `@re-dev/react-truncate`, `react-lines-ellipsis`, `react-truncate-markup` and CSS `line-clamp`; GUIDE gains streaming, `toggleProps`, `data-truncated` and layout sections; demo gains an LLM streaming card.
- CI: Node 20/22/24 on React 19 plus a React 18 job, read-only `GITHUB_TOKEN`, `npm pack --dry-run`. New SSR (node environment) and compile-time type tests.
- Dev dependencies: `@rollup/plugin-terser` 1.x (drops vulnerable `serialize-javascript`), Jest 30.5.
- Size budget raised to 4.5 kB gzipped; bundles are ~4.0 kB (ESM) / ~4.1 kB (CJS), up from 3.90 / 3.99 kB.

## [1.6.0] - 2026-12-20

### Features
- **LLM streaming-safe mode (`streaming`):** Added `streaming?: boolean` (default `false`) to `<Ellipsis>` and `useTruncation`. While `streaming={true}`, updates stay on zero-jitter CSS `line-clamp`, skip `Intl.Segmenter` and DOM probe allocations, and coalesce overflow measurements to at most one `requestAnimationFrame` (via `ownerDocument.defaultView`). Pending frames are cancelled cleanly on unmount or exit, guarded against stale late callbacks, and transitioning `streaming` from `true` → `false` triggers an immediate final measurement.
- **Headless `useTruncation(ref, options?)` hook:** Exported reusable `useTruncation`, `UseTruncationOptions`, and `UseTruncationResult` from the package root (`src/useTruncation.ts`), providing `ResizeObserver` overflow detection with iframe-safe `resize` fallback, optional `streaming` rAF coalescing, manual `measure()`, and automatic observer rebinding on element swaps. Reused internally by `<Ellipsis>`.

### Fixes & Accessibility
- **Polymorphic `as` observer leak:** Rebound `ResizeObserver` cleanly whenever the `as` tag changes in both CSS and JS-measured modes instead of leaving observers attached to a detached element.
- **WAI-ARIA `aria-controls`:** Automatically linked default sibling expand/collapse buttons to the clamped element via React 18+ `useId()` (respecting an explicit `id` prop), while omitting circular `aria-controls` on inline toggles.
- **React 19 ref cleanup forwarding:** Forwarded cleanup functions returned by callback refs while clearing `innerRef.current`.
- **Performance (CSS/streaming paths):** Computed `plainText` only when needed for JS truncation or `tooltip={true}`, skipped `splitGraphemes` in CSS/streaming mode (eliminating O(N²) allocations during streaming), cached `Intl.Segmenter` by constructor reference, and removed duplicate `React.Children.toArray` calls.
- **DOM & purity hardening:** Replaced `Math.random()` fallback in `toggleStyleKey` with a deterministic object token, stripped `id` from cloned inline toggle probes, passed stable `setToggleMeasureRef` callback instead of inline arrows, omitted empty `style={}` when expanded without custom styles, and made the `"use client";` guard match exact semicolon prefix.

### AI Discoverability & Trust Files
- Added `llms.txt` (exported at `./llms.txt`), `AGENTS.md`, `SECURITY.md`, and `skills/react-text-ellipsis-clamp/SKILL.md`.
- Updated `README.md` with `@re-dev/react-truncate` comparison table, LLM streaming recipe, `useTruncation` example, and AI discoverability links.
- Updated `demo/index.html` version/size badges and summary.
- Kept zero runtime dependencies and kept both `dist/index.mjs` (3.90 kB gzipped) and `dist/index.cjs` (3.99 kB gzipped) under the 4 kB gzip budget.

## [1.5.1] - 2026-12-14

### Fixes
- **React Server Components:** prepended `"use client";` directive to both `dist/index.mjs` and `dist/index.cjs` outputs after bundling/minification.
- **Package `exports`:** exposed `./package.json`.

## [1.5.0] - 2026-12-13

### Fixes
- **`onTruncateChange` is pure / StrictMode-safe:** it was called inside a `setState` updater (which React may run twice). It is now fired from an effect that compares against the last reported value, so it fires exactly once per change.
- **Rich children are no longer flattened:** `mode="middle"`, `mode="start"`, `wordBoundary` and `inlineToggle` render a truncated plain string. When `children` contains elements they now fall back to the CSS end clamp (toggle rendered below the block) and log a development warning, instead of silently dropping links/markup. *Behaviour change:* such content is end-clamped rather than middle/start-truncated.
- **Accessibility:** when JS truncation shortens the text, the shortened string is `aria-hidden` and the full text is rendered in a visually-hidden span (`data-ellipsis-full-text`), so screen readers read the complete text. Note that `element.textContent` now contains both strings in this case.
- **No flash of untruncated text:** measurement runs in an isomorphic layout effect (plain effect during SSR).
- **Fewer re-measurements:** the measurement effect no longer depends on `children` / `toggleStyle` identity (keys on text content and a serialized `toggleStyle`), so inline JSX/objects don't trigger a full binary search on every render.
- **Linear word-boundary snapping:** `wordBoundary` cut-point snapping no longer joins slices in a loop (was O(n²) per candidate).
- **More accurate measurement probe:** copies `text-transform`, `word-spacing`, `font-variant`, `font-feature-settings`, `font-kerning`, `text-indent`, `tab-size`, `text-rendering`, `hyphens`, `direction`, `writing-mode` (and more) from the computed style, and is mounted on `document.body` so parent-scoped CSS selectors can't restyle it.
- **Types:** removed the dependency on the `React.JSX` namespace (`as` is now typed via `React.ElementType` intrinsic names and props via `React.ComponentPropsWithoutRef`), and `react` is imported as a namespace so the declarations don't require `esModuleInterop`.
- **Packaging:** `require` consumers now get CommonJS declarations (`dist/index.d.cts`); relative specifiers in declarations are explicit for `node16`/`nodenext` resolution.
- **Peer dependency:** `react` peer range corrected to `>=16.14.0` — the build imports `react/jsx-runtime`, which does not exist in React 16.8–16.13. README/GUIDE updated accordingly.

### Tooling & Docs
- Jest: removed the `babel-jest` transform (there is no Babel config); CI now runs `npm run test:coverage` so thresholds are enforced (branch threshold set to 75% to match what jsdom can exercise).
- `.bundlesizerc.json` is now enforced by `npm run size:check` (`scripts/check-size.mjs`, gzip via `node:zlib`) and run in CI. Budget updated to 4 kB: the real bundle is ~3.4 kB gzipped (docs previously claimed ~1.2 kB; 1.4.0 was already ~2.8 kB).
- README: `expanded` defaults to `undefined` (uncontrolled), not `false`; documented the JS-vs-CSS truncation behaviour (incl. `wordBoundary` in `mode="end"` switching to JS truncation).
- Removed unreferenced `SOCIAL_MEDIA.md` and `og-image.html`.

## 1.4.0 - 2026-12-07

### Features
- **Start Truncation (`mode="start"`):** Extended `EllipsisMode` to `'end' | 'middle' | 'start'`, adding binary-searched start truncation (`...trailing-text`) for file paths, breadcrumbs, and trailing identifiers.
- **Word-Boundary Snapping (`wordBoundary`):** Added `wordBoundary?: boolean` (default `false`) to snap binary-searched cut points in `end`, `start`, and `middle` modes to whitespace boundaries when whitespace exists (falling back to grapheme cuts for unbroken words).

### Fixes
- **Grapheme-Safe Unicode / Emoji Slicing:** Added `splitGraphemes()` via `Intl.Segmenter` (`granularity: 'grapheme'`) with `Array.from` fallback so emojis, ZWJ sequences, flag clusters, and combining marks are never split into lone surrogates or replacement characters.
- **Cross-Document / Iframe Safety:** Resolved `getComputedStyle` and the fallback `resize` listener from `ownerDocument.defaultView ?? window` so portaled and iframe-rendered instances measure accurately.

## 1.3.0 - 2026-12-06

### Features
- **Middle Truncation (`mode="middle"`, `middleRatio`, `ellipsisText`):** Added responsive binary-searched middle truncation preserving prefix + ellipsis + suffix (`middleRatio` default `0.55`, clamped `0.1..0.9`) for long filenames, wallet hashes, and URLs.
- **Inline Same-Line Toggle (`inlineToggle`):** Added `inlineToggle?: boolean` so `expandText` / `collapseText` renders inline inside the container on the final line while binary search accounts for the toggle width.
- **Interactive Demo & Tests:** Added `mode="middle"` filename/wallet/URL truncator controls (`width` & `middleRatio` sliders) and an `inlineToggle` card in `demo/index.html`, plus unit tests covering both features.

## 1.2.0 - 2026-12-05

### Improvements
- **Tooltip & Nested Content:** `tooltip={true}` now extracts plain text recursively from nested React elements/numbers, and automatically hides the redundant truncation tooltip while expanded.
- **Edge-Case Hardening:** Normalized `maxLines` to `>= 1` and suppressed the toggle button for empty `children` unless `alwaysShowToggle` is enabled.
- **Interactive Playground:** Rewrote `demo/index.html` into a modern dark/light zero-build React 19 + `./dist/index.mjs` playground featuring `maxLines` & width sliders (`ResizeObserver` verification), inside-vs-outside clamp comparison, and live JSX preview.
- **Documentation:** Slimmed `README.md` for npm clarity and added comprehensive `docs/GUIDE.md`.

## 1.1.0 - 2026-12-05

### Fixes
- **Critical UX Fix:** Moved the expand/collapse toggle button outside the `-webkit-line-clamp` / `overflow: hidden` container (rendered as a sibling fragment) so the button is never clipped when text overflows.
- **External JSX Runtime:** Added `react/jsx-runtime` and `react/jsx-dev-runtime` to Rollup `external` so React's JSX runtime is never bundled into `dist/`.
- Fixed TypeScript polymorphic `as` prop typing (`React.JSX.IntrinsicElements`) so `<Ellipsis as="p">` works without `as any`.
- Added standard CSS `lineClamp` alongside `WebkitLineClamp`.
- Removed dead duplicate files (`src/Ellipsis.min.tsx`, `rollup.min.config.js`, `scripts/dual-bundle.cjs`) and unsafe Terser flags.

### Features
- Added real overflow detection (`ResizeObserver` + scroll vs client size check) with `alwaysShowToggle?: boolean`.
- Added controlled & uncontrolled expansion: `expanded`, `defaultExpanded`, `onExpandChange`.
- Added truncation callback & native tooltip: `onTruncateChange`, `tooltip`.
- Added customization props: `expandText`, `collapseText`, `renderToggle`, `toggleClassName`, `toggleStyle`.
- Upgraded dev/test dependencies (TypeScript 5.9, Rollup 4, Jest 30, React 19 testing support, ESLint 9).
