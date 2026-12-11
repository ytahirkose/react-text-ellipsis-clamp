# react-text-ellipsis-clamp

[![npm version](https://badge.fury.io/js/react-text-ellipsis-clamp.svg)](https://badge.fury.io/js/react-text-ellipsis-clamp)
[![Live Demo](https://img.shields.io/badge/demo-live-6366f1)](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
[![CI](https://github.com/ytahirkose/react-text-ellipsis-clamp/workflows/CI/badge.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Lightweight, zero-dependency React component for CSS multiline `line-clamp` truncation, responsive `mode="middle"` truncation, inline `"Show more"` toggles (`inlineToggle`), and `ResizeObserver` overflow detection.

**[Live Demo →](https://ytahirkose.github.io/react-text-ellipsis-clamp/)** · **[Full Guide →](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)**

## Why `react-text-ellipsis-clamp`?

- **End, Middle & Start truncation** — CSS `line-clamp` plus binary-searched `mode="middle"` and `mode="start"` with grapheme-safe Unicode slicing and optional `wordBoundary` snapping
- **Sibling or inline toggle** — Render outside `-webkit-line-clamp` or inline on the final line (`inlineToggle`)
- **Smart overflow detection** — `ResizeObserver` hides toggles automatically whenever text fits
- **Controlled & uncontrolled** — Supports `expanded`, `defaultExpanded`, `onExpandChange`, and `tooltip`
- **React 16.14 – 19 & SSR safe** — External `react/jsx-runtime` (React 16.14+), strict polymorphic `as` prop
- **Accessible** — JS-truncated text keeps the full text available to screen readers

## Install

```bash
npm install react-text-ellipsis-clamp
```

## Quick Start

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Card({ description, filename }: { description: string; filename: string }) {
  return (
    <>
      <Ellipsis as="p" maxLines={2} expandable inlineToggle tooltip>
        {description}
      </Ellipsis>
      <Ellipsis mode="middle" maxLines={1} middleRatio={0.55} tooltip>
        {filename}
      </Ellipsis>
    </>
  );
}
```

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `maxLines` | `number` | `2` | Maximum lines before truncating |
| `mode` | `'end' \| 'middle' \| 'start'` | `'end'` | End clamp, binary-searched middle truncation, or start truncation |
| `middleRatio` | `number` | `0.55` | Prefix ratio for `mode="middle"` (`0.1`–`0.9`) |
| `ellipsisText` | `string` | `'...'` | Ellipsis string during binary-search truncation |
| `wordBoundary` | `boolean` | `false` | Snap truncation boundaries to whitespace when available (in `mode="end"` this switches from the CSS clamp to JS truncation) |
| `inlineToggle` | `boolean` | `false` | Place toggle inline on the final clamped line |
| `expandable` | `boolean` | `false` | Render expand/collapse toggle when overflowing |
| `expanded` | `boolean` | `undefined` | Controlled expanded state (omit for uncontrolled) |
| `defaultExpanded` | `boolean` | `false` | Initial state in uncontrolled mode |
| `onExpandChange` / `onTruncateChange` | callbacks | — | Expansion & overflow state callbacks |
| `expandText` / `collapseText` | `React.ReactNode` | `'Show more'` / `'Show less'` | Toggle button labels |
| `renderToggle` | `(props) => React.ReactNode` | — | Custom toggle renderer |
| `alwaysShowToggle` | `boolean` | `false` | Always render toggle even when text fits |
| `tooltip` | `boolean \| string` | `false` | Native `title` tooltip when truncated |
| `toggleClassName` / `toggleStyle` | `string` / `CSSProperties` | — | Toggle styling |
| `as` | intrinsic tag name | `'div'` | Polymorphic HTML element |

> `mode="middle"`, `mode="start"`, `wordBoundary` and `inlineToggle` truncate with JS and render plain text, so they need plain string children. Children containing elements fall back to the CSS end clamp (toggle below) with a dev warning. See the [guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md#7-rich-children-accessibility--js-vs-css-truncation).

See the **[Full Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)** for `mode="middle"` examples, `inlineToggle` details, controlled recipes, ref forwarding, and SSR notes.

## Links

- [Live Interactive Playground](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
- [Full Documentation & Recipes](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)
- [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/react-text-ellipsis-clamp)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
