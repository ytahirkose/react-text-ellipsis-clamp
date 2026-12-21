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
| `mode` | `'end' \| 'middle' \| 'start'` | `'end'` | Truncation strategy (CSS `'end'` clamp, or binary-searched `'middle'` / `'start'`) |
| `middleRatio` | `number` | `0.55` | Prefix vs suffix proportion when `mode="middle"` (clamped `0.1..0.9`) |
| `ellipsisText` | `string` | `'...'` | Ellipsis delimiter used during binary-search truncation |
| `wordBoundary` | `boolean` | `false` | Snap JS truncation cuts to whitespace. In `mode="end"` this switches from the CSS clamp to JS truncation (CSS cannot snap to words) |
| `inlineToggle` | `boolean` | `false` | Place toggle button inline inside the final clamped line (uses JS truncation) |
| `expandable` | `boolean` | `false` | Render expand/collapse toggle when overflowing |
| `expanded` | `boolean` | `undefined` (uncontrolled) | Controlled expanded state; leave undefined to use `defaultExpanded` |
| `defaultExpanded` | `boolean` | `false` | Initial state for uncontrolled mode |
| `onExpandChange` | `(expanded: boolean) => void` | `undefined` | Callback when toggle is clicked |
| `onTruncateChange` | `(isTruncated: boolean) => void` | `undefined` | Callback fired when overflow state changes |
| `expandText` | `React.ReactNode` | `'Show more'` | Label when collapsed |
| `collapseText` | `React.ReactNode` | `'Show less'` | Label when expanded |
| `renderToggle` | `(props: EllipsisToggleRenderProps) => React.ReactNode` | `undefined` | Custom toggle renderer; props are `{ expanded, toggle, isTruncated, toggleProps }` |
| `alwaysShowToggle` | `boolean` | `false` | Always display toggle even when text fits |
| `tooltip` | `boolean \| string` | `false` | Native `title` tooltip when truncated, or custom string |
| `toggleClassName` | `string` | `undefined` | CSS class for default toggle button |
| `toggleStyle` | `React.CSSProperties` | `undefined` | Inline style for default toggle button |
| `streaming` | `boolean` | `false` | LLM streaming mode: CSS clamp only, rAF-coalesced overflow checks, final measurement when it turns `false` |
| `as` | intrinsic tag name (`'div'`, `'p'`, `'span'`, …) | `'div'` | Polymorphic intrinsic HTML element |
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

Spread `toggleProps` instead of wiring `onClick` yourself to keep the custom toggle accessible
(`type="button"`, `aria-expanded`, and `aria-controls` for sibling toggles):

```tsx
<Ellipsis
  maxLines={2}
  expandable
  renderToggle={({ toggleProps, expanded }) => (
    <button {...toggleProps} className="link-btn">{expanded ? 'Collapse ↑' : 'Read full bio ↓'}</button>
  )}
>
  {bio}
</Ellipsis>
```

### 3b. Styling Truncated Content (`data-truncated`)

The clamped element has `data-truncated="true"` while collapsed content overflows, so CSS can react
without extra state:

```css
.excerpt[data-truncated] {
  mask-image: linear-gradient(#000 60%, transparent);
}
```

### 4. Polymorphic `as` & Strict TypeScript Types

Supports React 16.14 through React 19 (the build imports the automatic `react/jsx-runtime`, available since React 16.14). The public types don't rely on the `React.JSX` namespace, so older `@types/react` versions work too:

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

### 7. Rich Children, Accessibility & JS vs CSS Truncation

- `mode="end"` (default) uses pure CSS `line-clamp`: markup inside `children` (links, `<strong>`, …) is preserved and screen readers always get the full text.
- `mode="middle"`, `mode="start"`, `wordBoundary` and `inlineToggle` use JS binary-search truncation, which renders a **plain string**. They therefore only apply when `children` is plain text (strings/numbers). If `children` contains elements, the component falls back to the CSS end clamp (with the toggle rendered below the block) and logs a development warning instead of silently flattening your markup.
- When JS truncation shortens the text, the shortened string is `aria-hidden` and the full text is rendered in a visually-hidden span, so assistive technology reads the complete content.
- Measurement runs in a layout effect, so there is no flash of untruncated text on the client.

### 8. LLM Streaming & the Headless Hook

- `streaming={isStreaming}` keeps the component on the CSS clamp while tokens arrive (even for
  `mode="middle"`, `wordBoundary`, `inlineToggle`), coalesces overflow checks to one
  `requestAnimationFrame`, and runs a final measurement when streaming ends.
- `useTruncation(ref, { contentKey, streaming })` gives you `isTruncated`, `hasMeasured` and
  `measure()` for elements you clamp yourself (e.g. Tailwind `line-clamp-2`). It never styles the
  element.
- Both re-measure on `ResizeObserver`, on window `resize` (fallback), and when web fonts finish
  loading (`document.fonts` `loadingdone`).

### 9. Layout Notes for JS Modes

- JS truncation measures the element's own layout width (`offsetWidth`; CSS transforms such as
  `scale()` are ignored). Inside flex rows give the element room to shrink (`min-width: 0`).
- After animations the observers cannot see, call `measure()` from `useTruncation` or re-key the
  element.

### 10. SSR & Browser Compatibility

- **SSR Safe:** Avoids `window` / `ResizeObserver` access during server rendering (`renderToString` works cleanly).
- **Modern Browsers:** Uses standard CSS `line-clamp` + `-webkit-line-clamp` (Chrome, Firefox 68+, Safari, Edge).
- **Zero Bundled Runtime:** React's `react/jsx-runtime` and `react` are marked external in both ESM (`dist/index.mjs`) and CJS (`dist/index.cjs`).

---

## Development & Bundle Size

- **ESM (`dist/index.mjs`):** ~8.6 KB minified (~4.0 KB gzipped)
- **CJS (`dist/index.cjs`):** ~9.0 KB minified (~4.1 KB gzipped)
- Budgets live in `.bundlesizerc.json` and are enforced by `npm run size:check` (run after `npm run build`; CI runs it)
- **Dependencies:** 0 runtime dependencies

```bash
npm install
npm run typecheck
npm run lint
npm test            # or: npm run test:coverage (enforces coverage thresholds, used in CI)
npm run build
npm run size:check
```
