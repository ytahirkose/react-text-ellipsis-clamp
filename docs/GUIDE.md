# react-text-ellipsis-clamp — Full Guide

Complete reference for multiline CSS `line-clamp`, responsive `mode="middle"` truncation, inline `"Show more"` toggles (`inlineToggle`), `ResizeObserver` overflow detection, controlled/uncontrolled expansion, tooltips, polymorphic elements, and TypeScript usage.

- **[Live Interactive Playground →](https://ytahirkose.github.io/react-text-ellipsis-clamp/)**
- **[NPM Package →](https://www.npmjs.com/package/react-text-ellipsis-clamp)**

---

## Why Outside-Clamp Toggle Rendering?

A common CSS `-webkit-line-clamp` pitfall is rendering a `"Show more"` button **inside** the clamped container. Because `-webkit-line-clamp` works together with `overflow: hidden`, the toggle button itself gets clipped whenever the text exceeds `maxLines`.

`react-text-ellipsis-clamp` renders the text element and toggle button as a sibling fragment:

```tsx
<>
  <div style={{ display: '-webkit-box', WebkitLineClamp: 2, overflow: 'hidden', ... }}>
    {children}
  </div>
  <button type="button" aria-expanded={expanded}>Show more</button>
</>
```

Combined with `ResizeObserver`, the toggle is shown **only when text actually overflows** (unless `alwaysShowToggle` is enabled).

---

## Full Props Reference

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `maxLines` | `number` | `2` | Maximum lines before truncating (clamped to `>= 1`) |
| `mode` | `'end' \| 'middle'` | `'end'` | Truncation strategy (`'end'` or binary-searched `'middle'`) |
| `middleRatio` | `number` | `0.55` | Prefix vs suffix proportion when `mode="middle"` (clamped `0.1..0.9`) |
| `ellipsisText` | `string` | `'...'` | Ellipsis delimiter used during binary-search truncation |
| `inlineToggle` | `boolean` | `false` | Place toggle button inline inside the final clamped line |
| `expandable` | `boolean` | `false` | Render expand/collapse toggle when overflowing |
| `expanded` | `boolean` | `undefined` | Controlled expanded state |
| `defaultExpanded` | `boolean` | `false` | Initial state for uncontrolled mode |
| `onExpandChange` | `(expanded: boolean) => void` | `undefined` | Callback when toggle is clicked |
| `onTruncateChange` | `(isTruncated: boolean) => void` | `undefined` | Callback fired when overflow state changes |
| `expandText` | `React.ReactNode` | `'Show more'` | Label when collapsed |
| `collapseText` | `React.ReactNode` | `'Show less'` | Label when expanded |
| `renderToggle` | `(props: EllipsisToggleRenderProps) => React.ReactNode` | `undefined` | Custom toggle button renderer |
| `alwaysShowToggle` | `boolean` | `false` | Always display toggle even when text fits |
| `tooltip` | `boolean \| string` | `false` | Native `title` tooltip when truncated, or custom string |
| `toggleClassName` | `string` | `undefined` | CSS class for default toggle button |
| `toggleStyle` | `React.CSSProperties` | `undefined` | Inline style for default toggle button |
| `as` | `keyof React.JSX.IntrinsicElements` | `'div'` | Polymorphic intrinsic HTML element |
| `title` | `string` | `undefined` | Explicit native `title` (overrides `tooltip`) |
| `ref` | `React.Ref<HTMLElement>` | `undefined` | Forwarded ref to the clamped text element |
| `style` | `React.CSSProperties` | `undefined` | Custom inline styles merged with clamp styles |

---

## Recipes & Patterns

### 1. Expandable Card with Overflow Detection & Tooltip

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function ArticleSummary({ summary }: { summary: string }) {
  return (
    <article className="card">
      <Ellipsis as="p" maxLines={3} expandable tooltip>
        {summary}
      </Ellipsis>
    </article>
  );
}
```

### 2. Controlled Expansion

```tsx
import { useState } from 'react';
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function ControlledExcerpt({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Ellipsis
      maxLines={2}
      expandable
      expanded={expanded}
      onExpandChange={setExpanded}
    >
      {text}
    </Ellipsis>
  );
}
```

### 3. Custom Toggle with `renderToggle` & `onTruncateChange`

```tsx
import { useState } from 'react';
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function CustomToggleBio({ bio }: { bio: string }) {
  const [truncated, setTruncated] = useState(false);

  return (
    <div>
      <Ellipsis
        maxLines={2}
        expandable
        onTruncateChange={setTruncated}
        renderToggle={({ expanded, toggle }) => (
          <button type="button" onClick={toggle} className="link-btn">
            {expanded ? 'Collapse ↑' : 'Read full bio ↓'}
          </button>
        )}
      >
        {bio}
      </Ellipsis>
      {truncated && <small>Long bio detected via ResizeObserver</small>}
    </div>
  );
}
```

### 4. Polymorphic `as` & Strict TypeScript Types

Supports React 16.8 through React 19 (`React.JSX.IntrinsicElements`):

```tsx
import { Ellipsis, type EllipsisProps } from 'react-text-ellipsis-clamp';

const props: EllipsisProps<'p'> = {
  as: 'p',
  maxLines: 3,
  expandable: true,
  children: 'Strongly typed paragraph attributes work automatically.'
};

<Ellipsis<'p'> {...props} />;
```

### 5. Middle Truncation for Filenames, Wallet Hashes, & URLs (`mode="middle"`)

Preserves both the leading prefix and trailing extension/hash using DOM binary search & `ResizeObserver`:

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

<Ellipsis mode="middle" maxLines={1} middleRatio={0.55} tooltip>
  quarterly-financial-report-q4-2026-audited-final-signed.pdf
</Ellipsis>
```

### 6. Inline Same-Line Toggle (`inlineToggle`)

When `expandable` and `inlineToggle` are enabled, the toggle button (`expandText` / `collapseText`) is measured inside the text container on the same final line so binary search reserves space for `"truncated text... Show more"` without wrapping to a new line:

```tsx
<Ellipsis maxLines={2} expandable inlineToggle expandText="Show more" collapseText="Show less">
  {longDescription}
</Ellipsis>
```

### 7. SSR & Browser Compatibility

- **SSR Safe:** Avoids `window` / `ResizeObserver` access during server rendering (`renderToString` works cleanly).
- **Modern Browsers:** Uses standard CSS `line-clamp` + `-webkit-line-clamp` (Chrome, Firefox 68+, Safari, Edge).
- **Zero Bundled Runtime:** React's `react/jsx-runtime` and `react` are marked external in both ESM (`dist/index.mjs`) and CJS (`dist/index.cjs`).

---

## Development & Bundle Size

- **ESM (`dist/index.mjs`):** ~2.17 KB minified (~1.22 KB gzipped)
- **CJS (`dist/index.cjs`):** ~2.20 KB minified (~1.20 KB gzipped)
- **Dependencies:** 0 runtime dependencies

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run size:check
```
