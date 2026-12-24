# react-text-ellipsis-clamp

Zero-dependency React component and `useTruncation` hook (~4.5 kB gzipped) for CSS multiline `line-clamp`, grapheme-safe middle/start truncation, inline toggles, and streaming LLM text. Supports React 16.14 to 19, SSR, and RSC (`"use client"` at byte 0).

[![npm](https://img.shields.io/npm/v/react-text-ellipsis-clamp.svg)](https://www.npmjs.com/package/react-text-ellipsis-clamp)
[![CI](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/badge/demo-live-6366f1)](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
[![License](https://img.shields.io/badge/license-MIT-yellow.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/LICENSE)

[Demo](https://ytahirkose.github.io/react-text-ellipsis-clamp/) · [Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md) · [llms.txt](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms.txt)

## Install

```bash
npm install react-text-ellipsis-clamp
```

## Quick Start

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Message({ text, filename, isStreaming }: { text: string; filename: string; isStreaming: boolean }) {
  return (
    <>
      <Ellipsis as="p" maxLines={3} expandable inlineToggle streaming={isStreaming} tooltip>
        {text}
      </Ellipsis>
      <Ellipsis mode="middle" maxLines={1} middleRatio={0.55} tooltip>
        {filename}
      </Ellipsis>
    </>
  );
}
```

While `streaming={true}`, `<Ellipsis>` stays on CSS `line-clamp` and coalesces overflow checks with `requestAnimationFrame`. When streaming ends, it runs a final measurement immediately.

## Headless `useTruncation` Hook

```tsx
import { useRef } from 'react';
import { useTruncation } from 'react-text-ellipsis-clamp';

const ref = useRef<HTMLParagraphElement>(null);
const { isTruncated, hasMeasured, measure } = useTruncation(ref, {
  maxLines: 2,
  streaming,
  contentKey: text,
});
```

## Key Props

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `maxLines` | `number` | `2` | Maximum lines before truncating |
| `mode` | `'end' \| 'middle' \| 'start'` | `'end'` | CSS end clamp or JS middle/start truncation |
| `middleRatio` | `number` | `0.55` | Prefix ratio for `mode="middle"` |
| `wordBoundary` | `boolean` | `false` | Snap truncation to whitespace (uses JS mode) |
| `inlineToggle` | `boolean` | `false` | Place toggle inline on the last clamped line |
| `streaming` | `boolean` | `false` | rAF-coalesced checks on CSS `line-clamp` while streaming |
| `expandable` / `expanded` | `boolean` | `false` / — | Show toggle and optionally control expansion |
| `renderToggle` | `(props) => ReactNode` | — | Custom toggle receiving `toggleProps` with ARIA wiring |

`mode="middle"`, `mode="start"`, `wordBoundary`, and `inlineToggle` measure with JS and require plain string children (JSX children fall back to CSS end clamp). Inside flex rows, give the element `flex: 1 1 0; min-width: 0`. Full API: [Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md).

## When to use

Use plain CSS `line-clamp` if you never need a toggle, overflow signal, or middle truncation. Pick `react-truncate-markup` if you must truncate inside rich JSX markup at an exact character. Pick `react-text-ellipsis-clamp` for a tiny zero-dependency component with CSS end clamp, grapheme-safe middle/start truncation, accessible toggles, and streaming updates.

## Docs

- [Full Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md) · [SECURITY.md](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/SECURITY.md)
- [AGENTS.md](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/AGENTS.md) · [llms.txt](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms.txt) · [llms-full.txt](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms-full.txt)

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
