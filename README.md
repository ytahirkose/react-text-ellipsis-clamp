# react-text-ellipsis-clamp

[![npm version](https://badge.fury.io/js/react-text-ellipsis-clamp.svg)](https://badge.fury.io/js/react-text-ellipsis-clamp)
[![Live Demo](https://img.shields.io/badge/demo-live-6366f1)](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
[![CI](https://github.com/ytahirkose/react-text-ellipsis-clamp/workflows/CI/badge.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Lightweight, zero-dependency React component (~1.2 KB gzipped) for CSS multiline `line-clamp` truncation with `ResizeObserver` overflow detection and accessible expand/collapse controls.

**[Live Demo →](https://ytahirkose.github.io/react-text-ellipsis-clamp/)** · **[Full Guide →](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)**

## Why `react-text-ellipsis-clamp`?

- **Never clips the toggle** — Renders the expand/collapse button outside `-webkit-line-clamp`
- **Smart overflow detection** — Automatically hides the toggle when text fits (`ResizeObserver`)
- **Controlled & uncontrolled** — Supports `expanded`, `defaultExpanded`, and `onExpandChange`
- **Accessible & native tooltips** — `aria-expanded` toggle + optional `title` tooltip when truncated
- **React 16.8 – 19 & SSR safe** — External `react/jsx-runtime`, full polymorphic TypeScript `as` prop

## Install

```bash
npm install react-text-ellipsis-clamp
```

## Quick Start

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Card({ description }: { description: string }) {
  return (
    <Ellipsis as="p" maxLines={2} expandable tooltip>
      {description}
    </Ellipsis>
  );
}
```

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `maxLines` | `number` | `2` | Maximum lines before truncating |
| `expandable` | `boolean` | `false` | Render expand/collapse toggle when overflowing |
| `expanded` | `boolean` | — | Controlled expanded state |
| `defaultExpanded` | `boolean` | `false` | Initial uncontrolled expanded state |
| `onExpandChange` | `(expanded: boolean) => void` | — | Fired when expanded state changes |
| `onTruncateChange` | `(isTruncated: boolean) => void` | — | Fired when overflow truncation changes |
| `expandText` | `React.ReactNode` | `'Show more'` | Label for expand button |
| `collapseText` | `React.ReactNode` | `'Show less'` | Label for collapse button |
| `renderToggle` | `(props) => React.ReactNode` | — | Custom toggle renderer |
| `alwaysShowToggle` | `boolean` | `false` | Always render toggle even when text fits |
| `tooltip` | `boolean \| string` | `false` | Native `title` tooltip when truncated |
| `toggleClassName` | `string` | — | Class name for default toggle button |
| `toggleStyle` | `React.CSSProperties` | — | Inline style for default toggle button |
| `as` | `keyof React.JSX.IntrinsicElements` | `'div'` | HTML element to render |
| `style` / `ref` | `CSSProperties` / `Ref` | — | Custom styles & forwarded element ref |

See the **[Full Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)** for custom toggle recipes, controlled patterns, ref forwarding, and SSR notes.

## Links

- [Live Interactive Playground](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
- [Full Documentation & Recipes](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)
- [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/react-text-ellipsis-clamp)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
