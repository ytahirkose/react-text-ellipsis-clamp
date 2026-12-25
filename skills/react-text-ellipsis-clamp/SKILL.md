---
name: react-text-ellipsis-clamp
description: Use when a React app needs to clamp text to N lines with a Show more/less button, shorten file names, hashes, URLs or paths in the middle or at the start, clamp text that is still streaming, or detect whether a CSS-clamped element is cut off. Not needed for a plain visual clamp, where CSS -webkit-line-clamp is enough.
---

# react-text-ellipsis-clamp

A React component (`<Ellipsis>`) and a hook (`useTruncation`). Works with React 16.14 to 19 and with server rendering; both bundles start with `"use client";`. No runtime dependencies, about 5 kB gzipped.

## Decision Guide

- **Simple multiline clamp or rich JSX children (`<a>`, `<strong>`)**: use `<Ellipsis maxLines={2} expandable tooltip>`.
- **Filenames, wallet addresses, URLs**: use `<Ellipsis mode="middle" maxLines={1} middleRatio={0.55} tooltip>`.
- **File paths or breadcrumbs (keep trailing segment)**: use `<Ellipsis mode="start" maxLines={1} tooltip>`.
- **Whole-word cuts or inline `"… Show more"` on the last line**: add `wordBoundary` and/or `inlineToggle` (requires plain string/number children).
- **LLM / AI token streaming**: pass `streaming={isStreaming}` so text stays on the CSS clamp and overflow is checked at most once per frame. It is measured one last time when `isStreaming` turns `false`.
- **Custom toggle**: `renderToggle={({ toggleProps, expanded }) => <button {...toggleProps}>…</button>}` (keeps `aria-expanded` / `aria-controls`).
- **Fade or style only while clipped / expanded**: target `[data-truncated]` / `[data-expanded]` in CSS (overflow is measured only with `expandable`, `tooltip`, `onTruncateChange` or a JS mode).
- **Migrating from `react-truncate`, `react-lines-ellipsis`, `react-truncate-markup` or `react-text-truncate`**: see the prop maps in `llms-full.txt` ("Migrating from other packages").
- **Custom layout / Tailwind `line-clamp-*` without `<Ellipsis>`**: use `useTruncation(ref, { maxLines, streaming, contentKey, onTruncateChange })`. Do not use the unprefixed `line-clamp` property with it: its hidden lines cannot be measured.

## Key Recipes

### Expandable Paragraph with Inline Toggle

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Bio({ text }: { text: string }) {
  return (
    <Ellipsis as="p" maxLines={3} expandable inlineToggle tooltip>
      {text}
    </Ellipsis>
  );
}
```

### LLM Streaming Message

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

### Headless Hook

```tsx
import { useRef } from 'react';
import { useTruncation } from 'react-text-ellipsis-clamp';

export function ClampedSummary({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { isTruncated, hasMeasured, measure } = useTruncation(ref, {
    maxLines: 2,
    contentKey: text
  });
  return (
    <>
      <div ref={ref} style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {text}
      </div>
      {hasMeasured && isTruncated && <button type="button" onClick={measure}>Recheck</button>}
    </>
  );
}
```

## Gotchas

- `mode="middle"`, `mode="start"`, `wordBoundary`, and `inlineToggle` flatten to plain text, so rich JSX children automatically fall back to the CSS end clamp with a sibling toggle below (and log a dev warning).
- Keep `onTruncateChange` handlers lightweight; the library already guarantees StrictMode-safe single firing per transition.
- When JS truncation shortens text, the visible text is `aria-hidden="true"` and the full text lives in `<span data-ellipsis-full-text>`. Query visible text by ignoring `[data-ellipsis-full-text]` in tests.
- jsdom has no layout: without mocks the "Show more" toggle is rendered (not measured yet) but `data-truncated` is never set. Mock `clientHeight`/`scrollHeight` on `HTMLElement.prototype` to test truncated states.
- JS modes measure the element's own width. In a flex row pass `style={{ flex: '1 1 0', minWidth: 0 }}`; inline tags (`as="span"`) automatically render `display: block` in JS modes.
- Copying JS-truncated text yields the full text (the visible shortened copy is `user-select: none`, so part of it cannot be selected on its own).
- Full reference: `node_modules/react-text-ellipsis-clamp/llms-full.txt`.
- Do not add `overflow: hidden` wrappers around sibling toggle buttons; `<Ellipsis>` renders sibling toggles outside the clamped element specifically to avoid clipping.
