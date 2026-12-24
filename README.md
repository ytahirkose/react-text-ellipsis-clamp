# react-text-ellipsis-clamp

[![npm version](https://badge.fury.io/js/react-text-ellipsis-clamp.svg)](https://badge.fury.io/js/react-text-ellipsis-clamp)
[![Live Demo](https://img.shields.io/badge/demo-live-6366f1)](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
[![CI](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Lightweight (~4.5 kB gzipped), zero-dependency React component and headless `useTruncation` hook for CSS multiline `line-clamp`, grapheme-safe `mode="middle"` / `mode="start"` truncation, inline `"Show more"` toggles (`inlineToggle`), LLM streaming-safe updates (`streaming`), and `ResizeObserver` overflow detection.

**[Live Demo →](https://ytahirkose.github.io/react-text-ellipsis-clamp/)** · **[Full Guide →](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)** · **[llms.txt →](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms.txt)** · **[llms-full.txt →](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms-full.txt)**

## Features

- **End, Middle & Start truncation** — CSS `line-clamp` plus binary-searched `mode="middle"` / `mode="start"` with grapheme-safe `Intl.Segmenter` slicing and optional `wordBoundary` snapping
- **LLM streaming-safe (`streaming`)** — Coalesces checks via `requestAnimationFrame`, stays on CSS `line-clamp` while streaming, and runs a final measurement when done
- **Headless `useTruncation` hook** — Reuse `ResizeObserver` overflow detection, streaming rAF coalescing, and manual `measure()` directly
- **Sibling or inline toggle** — Render outside `-webkit-line-clamp` (`aria-controls`) or inline on the final line (`inlineToggle`); custom toggles receive `toggleProps` via `renderToggle`
- **Styling & state** — `data-truncated` / `data-expanded` attributes, controlled/uncontrolled expansion, `tooltip`, and web-font re-measurement
- **React 16.14–19 & SSR/RSC** — `"use client"` at byte 0, zero dependencies, classic `createElement`, React 19 ref cleanup forwarding, and screen-reader full text (`[data-ellipsis-full-text]`)

## Comparison

| | `react-text-ellipsis-clamp` | `@re-dev/react-truncate` | `react-show-more-text` | `react-lines-ellipsis` | `react-truncate-markup` | CSS `line-clamp` |
| --- | --- | --- | --- | --- | --- | --- |
| Runtime dependencies | 0 | 0 | 1 | 0 | 4 | 0 |
| Bundled TypeScript types | Yes | Yes | Yes | No | Yes | n/a |
| End clamp | CSS | JS measurement | JS measurement | JS measurement | JS measurement | CSS |
| Middle / start truncation | Both, multi-line | Middle (`MiddleTruncate`) | No | No | No | No |
| Rich JSX children | End clamp only | Opt-in `preserveMarkup` | No | `HTMLEllipsis` | Yes | Yes |
| Built-in Show more/less + ARIA | Sibling or inline | `ShowMore` component | Yes | No | No | No |
| LLM streaming mode | Yes | No | No | No | No | n/a |
| Headless overflow hook | `useTruncation` | No | No | No | No | No |
| `"use client"` (RSC) | Yes | Yes | Unknown | Unknown | Unknown | n/a |

`react-truncate` and `react-text-truncate` are unmaintained; see [Migrating](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md#migrating-from-other-packages).
Pick `react-truncate-markup` to truncate *inside* rich markup at an exact character; pick plain CSS if you do not need a toggle, middle truncation, or an overflow signal.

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

## LLM Streaming Recipe

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function AssistantMessage({ text, isStreaming }: { text: string; isStreaming: boolean }) {
  return (
    <Ellipsis as="p" maxLines={4} expandable streaming={isStreaming} tooltip>
      {text}
    </Ellipsis>
  );
}
```

For a custom toggle, spread `toggleProps` to keep `aria-expanded` / `aria-controls`:

```tsx
<Ellipsis
  maxLines={4}
  expandable
  streaming={isStreaming}
  renderToggle={({ toggleProps, expanded }) => (
    <button {...toggleProps}>{expanded ? 'Show less' : 'Show full answer'}</button>
  )}
>
  {text}
</Ellipsis>
```

While `streaming={true}`, `<Ellipsis>` stays on zero-jitter CSS `line-clamp`, skips `Intl.Segmenter` and DOM probe allocations, and coalesces overflow checks to at most one `requestAnimationFrame`. When `streaming` turns `false`, pending frames are cancelled and a fresh final measurement runs immediately.

## Headless `useTruncation` Hook

```tsx
import { useRef } from 'react';
import { useTruncation } from 'react-text-ellipsis-clamp';

export function CustomClampedText({ text, streaming }: { text: string; streaming?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { isTruncated, hasMeasured, measure } = useTruncation(ref, {
    maxLines: 2,
    streaming,
    contentKey: text
  });

  return (
    <div>
      <p
        ref={ref}
        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {text}
      </p>
      {hasMeasured && isTruncated && (
        <button type="button" onClick={measure}>Recheck overflow</button>
      )}
    </div>
  );
}
```

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `maxLines` | `number` | `2` | Maximum lines before truncating (clamped `>= 1`; non-finite -> `2`) |
| `mode` | `'end' \| 'middle' \| 'start'` | `'end'` | End clamp, binary-searched middle truncation, or start truncation |
| `middleRatio` | `number` | `0.55` | Prefix ratio for `mode="middle"` (`0.1`–`0.9`) |
| `ellipsisText` | `string` | `'...'` | Ellipsis string during binary-search truncation |
| `wordBoundary` | `boolean` | `false` | Snap truncation boundaries to whitespace when available (in `mode="end"` this switches from the CSS clamp to JS truncation) |
| `inlineToggle` | `boolean` | `false` | Place toggle inline on the final clamped line |
| `streaming` | `boolean` | `false` | LLM streaming-safe mode (rAF-coalesced checks + zero-jitter CSS clamp during active streaming) |
| `expandable` | `boolean` | `false` | Render expand/collapse toggle when overflowing |
| `expanded` | `boolean` | `undefined` | Controlled expanded state (omit for uncontrolled) |
| `defaultExpanded` | `boolean` | `false` | Initial state in uncontrolled mode |
| `onExpandChange` / `onTruncateChange` | callbacks | — | Expansion & overflow state callbacks (StrictMode-safe) |
| `expandText` / `collapseText` | `React.ReactNode` | `'Show more'` / `'Show less'` | Toggle button labels |
| `renderToggle` | `(props) => React.ReactNode` | — | Custom toggle renderer; receives `{ expanded, toggle, isTruncated, toggleProps }` — spread `toggleProps` on your `<button>` |
| `alwaysShowToggle` | `boolean` | `false` | Always render toggle even when text fits |
| `tooltip` | `boolean \| string` | `false` | Native `title` tooltip when truncated |
| `toggleClassName` / `toggleStyle` | `string` / `CSSProperties` | — | Toggle styling |
| `as` | intrinsic tag name | `'div'` | Polymorphic HTML element (inline tags render `display: block` in JS modes) |
| `title` | `string` | — | Native `title`; wins over `tooltip` |
| `id` / `style` / `className` / `data-*` / … | native attributes | — | Forwarded to the clamped element (`style` is merged last) |
| `ref` | `Ref<HTMLElement>` | — | Points at the clamped element (React 19 ref cleanups forwarded) |

The clamped element carries `data-truncated="true"` while collapsed content overflows and
`data-expanded="true"` while expanded. Overflow is measured only when something needs it
(`expandable`, `tooltip`, `onTruncateChange`, or a JS mode), so a bare CSS clamp stays measurement-free.

```css
.excerpt[data-truncated] { mask-image: linear-gradient(#000 60%, transparent); }
.excerpt[data-expanded] { max-height: none; }
```

> `mode="middle"`, `mode="start"`, `wordBoundary` and `inlineToggle` truncate with JS and render plain text, so they need plain string children. Children containing elements fall back to the CSS end clamp (toggle below) with a dev warning. See the [guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md#7-rich-children-accessibility--js-vs-css-truncation).
>
> JS modes measure the element's own width. Inside a flex row give it `flex: 1 1 0; min-width: 0` (or a width); see [layout notes](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md#9-layout-notes-for-js-modes).

See the **[Full Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)** for `mode="middle"` examples, `inlineToggle` details, controlled recipes, ref forwarding, and SSR notes.

## AI & Agent Discoverability

- [`llms.txt`](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms.txt) (also exported at `react-text-ellipsis-clamp/llms.txt`)
- [`llms-full.txt`](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms-full.txt) — complete API, rendered DOM, recipes (chat UIs, agent logs), migration prop maps, testing, troubleshooting and pitfalls (exported at `react-text-ellipsis-clamp/llms-full.txt`)
- Raw URLs for agents without a checkout: `https://unpkg.com/react-text-ellipsis-clamp/llms.txt`, `https://unpkg.com/react-text-ellipsis-clamp/llms-full.txt`
- [`AGENTS.md`](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/AGENTS.md)
- [`skills/react-text-ellipsis-clamp/SKILL.md`](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/skills/react-text-ellipsis-clamp/SKILL.md)
- [`SECURITY.md`](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/SECURITY.md)

## Links

- [Live Interactive Playground](https://ytahirkose.github.io/react-text-ellipsis-clamp/)
- [Full Documentation & Recipes](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md)
- [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/react-text-ellipsis-clamp)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
