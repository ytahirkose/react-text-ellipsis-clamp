# AGENTS.md

Guidelines for coding agents working in `react-text-ellipsis-clamp`.

## Commands

- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Tests (standard): `npm test`
- Tests (CI coverage thresholds): `npm run test:coverage`
- Build (ESM + CJS + `.d.ts` + `.d.cts` + `"use client";` banner): `npm run build`
- Bundle size budget check (<= 4.5 kB gzipped): `npm run size:check`
- Dry-run pack: `npm pack --dry-run --json --cache /tmp/npm-cache`

## Architecture

- `src/index.ts` — public barrel exporting `Ellipsis`, `useTruncation`, and public TypeScript types.
- `src/useTruncation.ts` — headless `useTruncation` hook plus internal shared DOM/effect helpers (`useIsomorphicLayoutEffect`, `getOwnerWindow`, `isZeroBox`, `isOverflowing`, `observeResize`, `useTruncateReporter`).
- `src/Ellipsis.tsx` — polymorphic `<Ellipsis>` component combining CSS `-webkit-line-clamp` (via `useTruncation`) and off-screen `document.body`-mounted binary-search measurement for `mode="middle"`, `mode="start"`, `wordBoundary`, and `inlineToggle`.
- `scripts/emit-cts-types.mjs` — rewrites relative specifiers in `dist/*.d.ts` to `.js`, emits `dist/*.d.cts` with `.cjs` specifiers, and enforces `"use client";` at byte 0 of `dist/index.mjs` and `dist/index.cjs`.
- `__tests__/` — Jest + jsdom. jsdom has no layout: tests mock `clientHeight`/`scrollHeight`/`clientWidth`/`scrollWidth` on `HTMLElement.prototype` (see `mockLayout` helpers). `ssr.test.tsx` runs in the `node` environment. ts-jest type-checks tests, so `@ts-expect-error` lines are real type assertions.
- `llms.txt` (short) and `llms-full.txt` (complete API) are published and exported; keep them in sync with props/TSDoc.
- `scripts/check-size.mjs` — enforces `.bundlesizerc.json` gzip budgets (level 9) with zero extra dependencies.

## Invariants

1. **Zero runtime dependencies.** Never add `dependencies` to `package.json`; keep `react >= 16.14.0` as the sole peer dependency.
2. **Backwards compatibility.** Preserve all existing props, default values (`maxLines=2`, `mode="end"`, `streaming=false`, `middleRatio=0.55`), and `maxLines <= 0` -> `1` / non-finite -> `2` normalization.
3. **Client directive & types.** Keep `"use client";` at byte 0 of `dist/index.mjs` and `dist/index.cjs`. Published `.d.ts`/`.d.cts` must never reference `Buffer`, `BufferEncoding`, `NodeJS.*`, or `React.JSX`. Keep `import * as React from 'react'` in `src/Ellipsis.tsx` so declarations work without `esModuleInterop` and React 16.14–17 bundlers never fail on missing `useId`.
4. **Bundle budget.** Both `dist/index.mjs` and `dist/index.cjs` must remain `<= 4.5 kB` gzipped (`npm run size:check`).
5. **Streaming safety.** When `streaming={true}`, never perform synchronous layout reads (`scrollHeight`/`getBoundingClientRect`), never allocate `Intl.Segmenter` graphemes, keep in-flight rAFs coalesced (do not cancel on every token chunk), guard callbacks with a token, and run an immediate final measurement on `true -> false`.
6. **StrictMode & a11y.** Fire `onTruncateChange` only from an effect (`useTruncateReporter`), never from inside a state updater. Keep full text in `[data-ellipsis-full-text]` when JS truncation shortens content, and link sibling toggles via `aria-controls` (omitting circular `aria-controls` when inline).
7. **Cross-document safety.** Always resolve `getComputedStyle`, `resize` listeners, and `requestAnimationFrame`/`cancelAnimationFrame` via `ownerDocument.defaultView` (and `document.fonts` via `ownerDocument`).
   Measure widths with `offsetWidth` when `getBoundingClientRect()` disagrees (transforms).
8. **Public surface docs.** Every exported symbol and prop has TSDoc with `@default` where applicable. When adding or changing a prop update: TSDoc, README props table, `docs/GUIDE.md`, `llms.txt`, `llms-full.txt`, `skills/.../SKILL.md`, CHANGELOG.
9. **React matrix.** CI runs React 19 (Node 20/22/24) and React 18. Gate React-19-only behaviour in tests on `React.version`.
10. **Coverage thresholds.** CI requires `branches >= 75`, `functions >= 80`, `lines >= 80`, `statements >= 80`.
