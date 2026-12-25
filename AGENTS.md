# AGENTS.md

Guidelines for coding agents working in `react-text-ellipsis-clamp`.

## Commands

Development needs Node.js `^20.19 || ^22.13 || >=24` (ESLint 10; CI tests 22, 24 and 26; jsdom's patched `parse5@8` is ESM-only and the terser plugin's `serialize-javascript` uses the global `crypto`); the published package supports Node >= 18.
Install with `npm ci` (the lockfile is committed; CI uses `npm ci --ignore-scripts`, no dependency needs its install script).

- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Tests (standard): `npm test`
- Tests (CI coverage thresholds): `npm run test:coverage`
- Build (ESM + CJS + `.d.ts` + `.d.cts` + `"use client";` banner, then `scripts/verify-dist.mjs`): `npm run build`
- Bundle size budget check (<= 5 kB gzipped): `npm run size:check`
- Dry-run pack: `npm pack --dry-run --json --cache /tmp/npm-cache`
- Consumer smoke test (packs the tarball; ESM import + CJS require + SSR render on React 16.14, 17, 18, 19; needs network): `npm run smoke:react`
- Package lint: `npx publint` and `npx @arethetypeswrong/cli --pack . --exclude-entrypoints llms.txt llms-full.txt`

## Architecture

- `src/index.ts` — public barrel exporting `Ellipsis`, `useTruncation`, and public TypeScript types.
- `src/useTruncation.ts` — headless `useTruncation` hook plus internal shared DOM/effect helpers (`useIsomorphicLayoutEffect`, `getOwnerWindow`, `isZeroBox`, `isOverflowing`, `observeResize`, `useTruncateReporter`).
- `src/Ellipsis.tsx` — polymorphic `<Ellipsis>` component combining CSS `-webkit-line-clamp` (via `useTruncation`) and off-screen `document.body`-mounted binary-search measurement for `mode="middle"`, `mode="start"`, `wordBoundary`, and `inlineToggle`.
- `scripts/emit-cts-types.mjs` — rewrites relative specifiers in `dist/*.d.ts` to `.js`, emits `dist/*.d.cts` with `.cjs` specifiers, and enforces `"use client";` at byte 0 of `dist/index.mjs` and `dist/index.cjs`.
- `__tests__/` — Jest + jsdom. jsdom has no layout: tests mock `clientHeight`/`scrollHeight`/`clientWidth`/`scrollWidth` on `HTMLElement.prototype` (see `mockLayout` helpers). `ssr.test.tsx` runs in the `node` environment. ts-jest type-checks tests, so `@ts-expect-error` lines are real type assertions.
- `llms.txt` (short) and `llms-full.txt` (complete API) are published and exported; keep them in sync with props/TSDoc.
- `scripts/check-size.mjs` — enforces `.bundlesizerc.json` gzip budgets (level 9) with zero extra dependencies.
- `scripts/verify-dist.mjs` — fails the build if a bundle imports anything but `react` (e.g. `react/jsx-runtime`), lacks the `"use client";` banner, or a declaration file points at the wrong module format.
- `scripts/smoke-react.mjs` — consumer smoke test of the packed tarball across React versions (CI job `consumer-smoke`, Node 18, 24 and 26).

## Invariants

1. **Zero runtime dependencies.** Never add `dependencies` to `package.json`; keep `react >= 16.14.0` as the sole peer dependency.
2. **Backwards compatibility.** Preserve all existing props, default values (`maxLines=2`, `mode="end"`, `streaming=false`, `middleRatio=0.55`), and `maxLines <= 0` -> `1` / non-finite -> `2` normalization.
3. **Client directive, runtime & types.** Keep `"use client";` at byte 0 of `dist/index.mjs` and `dist/index.cjs`. Bundles are built with the classic JSX runtime (`jsx: 'react'` in rollup.config.js) and may import only `react` — never `react/jsx-runtime` (React 16/17 have no `exports` map, so strict ESM cannot resolve it). Published `.d.ts`/`.d.cts` must never reference `Buffer`, `BufferEncoding`, `NodeJS.*`, or `React.JSX`. Keep `import * as React from 'react'` in `src/Ellipsis.tsx` (it is the `createElement` factory, makes declarations work without `esModuleInterop`, and keeps React 16.14–17 from failing on a missing `useId` named import).
4. **Bundle budget.** Both `dist/index.mjs` and `dist/index.cjs` must remain `<= 5 kB` gzipped (`npm run size:check`).
5. **Streaming safety.** When `streaming={true}`, never perform synchronous layout reads (`scrollHeight`/`getBoundingClientRect`), never allocate `Intl.Segmenter` graphemes, keep in-flight rAFs coalesced (do not cancel on every token chunk), guard callbacks with a token, and run an immediate final measurement on `true -> false`.
6. **StrictMode & a11y.** Fire `onTruncateChange` only from an effect (`useTruncateReporter`), never from inside a state updater. Keep full text in `[data-ellipsis-full-text]` when JS truncation shortens content, and link sibling toggles via `aria-controls` (omitting circular `aria-controls` when inline).
7. **Cross-document safety.** Always resolve `getComputedStyle`, `resize` listeners, and `requestAnimationFrame`/`cancelAnimationFrame` via `ownerDocument.defaultView` (and `document.fonts` via `ownerDocument`; WebKit may not fire `loadingdone`, so `fonts.ready` is used too).
   Measure widths with the computed `width` (subpixel, unaffected by transforms and `zoom`); the rect / `offsetWidth` are fallbacks for test renderers.
8. **Public surface docs.** Every exported symbol and prop has TSDoc with `@default` where applicable. When adding or changing a prop update: TSDoc, README props table, `docs/GUIDE.md`, `llms.txt`, `llms-full.txt`, `skills/.../SKILL.md`, CHANGELOG.
9. **React matrix.** Unit tests: React 19 (Node 22/24/26) and React 18 (Node 24). Consumer smoke: React 16.14, 17, 18, 19 on Node 18, 24 and 26. Gate React-19-only behaviour in tests on `React.version`.
10. **Coverage thresholds.** CI requires `branches >= 75`, `functions >= 80`, `lines >= 80`, `statements >= 80`.
11. **JS-mode layout.** JS modes render inline tags (`INLINE_TAGS`) with `display: block` (not inline-block: it shrinks to the truncated text and never grows back) and add `min-width: 0` while collapsed; user `style` always wins (spread last). The visible shortened span is `aria-hidden` + `user-select: none`; the full text lives once in `[data-ellipsis-full-text]`. The probe copies the nearest `lang` (direction travels as the computed `direction` style).
12. **Measurement triggers.** `<Ellipsis>` passes a content signature (`contentKeyOf`, JSON of text/fragments/host elements) as `contentKey`, computed only while the overflow hook is enabled, so identical re-renders do not force layout. `className` and `style` are part of the signature. Rendering must always use the current `children`. Any component element (function/class, memo, forwardRef, lazy, context), portal or iterable makes the signature `null`, so the component re-measures whenever `children`, `className` or `style` get a new identity: components can render new text with identical props (context, stores).
13. **Clamp property.** Set only `-webkit-line-clamp`, never the unprefixed `lineClamp`. Newer WebKit builds support the standard property and remove the hidden lines from `scrollHeight`, so overflow could no longer be detected.
14. **Inline toggle probe.** The toggle clone is measured under `<body>`, so its computed typography and box styles (`TOGGLE_BOX_PROPERTIES`) are copied from the rendered toggle.
