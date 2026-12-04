# Changelog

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
