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
| `as` | intrinsic tag name (`'div'`, `'p'`, `'span'`, …) | `'div'` | Polymorphic intrinsic HTML element. In JS modes inline tags (`span`, `a`, `code`, …) render `display: block` (your `style.display` wins) |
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

### 3b. Styling Truncated / Expanded Content (`data-truncated`, `data-expanded`)

The clamped element has `data-truncated="true"` while collapsed content overflows and
`data-expanded="true"` while expanded, so CSS can react without extra state:

```css
.excerpt[data-truncated] {
  mask-image: linear-gradient(#000 60%, transparent);
}
.excerpt[data-expanded] {
  background: var(--surface-2);
}
```

Overflow is only measured when something consumes it: `expandable`, `tooltip`, `onTruncateChange`, or a
JS mode. A bare `<Ellipsis maxLines={2}>` is a pure CSS clamp with no observers, so it never gets
`data-truncated`. Add `onTruncateChange` (or `tooltip`) if you only want the attribute.

### 4. Polymorphic `as` & Strict TypeScript Types

Supports React 16.14 through React 19. The bundles use classic `React.createElement` and import only `react` (no `react/jsx-runtime`, which React 16/17 cannot resolve under strict ESM). Every release is smoke-tested with ESM `import`, CJS `require` and a server render on React 16.14, 17, 18 and 19 (`npm run smoke:react`). The public types don't rely on the `React.JSX` namespace, so older `@types/react` versions work too:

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
- When JS truncation shortens the text, the shortened string is `aria-hidden` and `user-select: none`, and the full text is rendered in a visually-hidden span. Assistive technology reads the complete content once, and selecting + copying the element copies the full original text. The trade-off: part of the visible shortened string cannot be selected on its own. `element.textContent` / `innerText` contain both strings; in tests, read the `aria-hidden` span for the visible text.
- Measurement runs in a layout effect, so there is no flash of untruncated text on client-rendered pages. With SSR, the CSS end clamp is exact from the first byte. JS modes render the full text (and the toggle, if `expandable`) until hydration measures, which causes a one-frame change.

### 8. LLM Streaming & the Headless Hook

- `streaming={isStreaming}` keeps the component on the CSS clamp while tokens arrive (even for
  `mode="middle"`, `wordBoundary`, `inlineToggle`), coalesces overflow checks to one
  `requestAnimationFrame`, and runs a final measurement when streaming ends.
- `useTruncation(ref, { contentKey, streaming })` gives you `isTruncated`, `hasMeasured` and
  `measure()` for elements you clamp yourself (e.g. Tailwind `line-clamp-2`). It never styles the
  element.
- Both re-measure on `ResizeObserver`, on window `resize` (fallback), and when web fonts finish
  loading (`document.fonts` `loadingdone`, coalesced to one animation frame).
- `<Ellipsis>` re-measures when the *content* changes (text, fragments and host elements such as a
  rendered Markdown tree), not on every parent render, so long chat histories don't force a layout per
  streamed token. Component children (`<FormattedMessage/>`, `<Trans/>`, your own components) can
  render new text with the same props (locale switch, store update), so they are still re-measured on
  every render.

#### AI SDK chat recipe

With the Vercel AI SDK 5 `useChat` hook (`@ai-sdk/react`), pass the live status only to the message that is streaming:

```tsx
import { useChat } from '@ai-sdk/react';
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Chat() {
  const { messages, status } = useChat();
  return messages.map((message, index) => {
    const text = message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');
    const isStreaming = status === 'streaming' && index === messages.length - 1;
    return (
      <Ellipsis
        key={message.id}
        maxLines={message.role === 'user' ? 6 : 12} // collapse long pasted prompts harder
        expandable
        streaming={isStreaming}
      >
        {text}
      </Ellipsis>
    );
  });
}
```

Rendering Markdown? Pass the rendered tree as children (`<Markdown>{text}</Markdown>`): it is
end-clamped with CSS and links stay clickable.

### 9. Layout Notes for JS Modes

- JS truncation measures the element's own width (`getBoundingClientRect()`, falling back to
  `offsetWidth` when they disagree, so CSS transforms such as `scale()` are ignored) against an
  off-screen probe that copies the element's typography (including `direction`) and its nearest `lang`. Hyphenation
  and CJK line breaking match the real element.
- Inline tags (`as="span"`, `a`, `code`, …) render with `display: block` in JS modes, because an inline
  box has no measurable width. In running text the element therefore starts on its own line. An
  auto-width `inline-block` is not used: it shrinks to the truncated text and never grows back. To stay
  inline, give it a fixed width: `style={{ display: 'inline-block', width: 240, verticalAlign: 'bottom' }}`.
- While collapsed, JS modes add `min-width: 0`. Inside a **flex row** give the element `flex: 1 1 0` (or a width):
  an auto-width flex item, `inline-block`, `float` or `max-content` grid track shrinks to the
  truncated text and will not grow back when space increases.
- After animations the observers cannot see, call `measure()` from `useTruncation` or re-key the
  element.

### 10. SSR & Browser Compatibility

- **SSR Safe:** Avoids `window` / `ResizeObserver` access during server rendering (`renderToString` works cleanly).
- **Modern Browsers:** Uses standard CSS `line-clamp` + `-webkit-line-clamp` (Chrome, Firefox 68+, Safari, Edge).
- **Zero Bundled Runtime:** `react` is the only import of both ESM (`dist/index.mjs`) and CJS (`dist/index.cjs`). `scripts/verify-dist.mjs` fails the build otherwise.

---

## Migrating from other packages

Prop names below were checked against each package's npm README (December 2026). Items marked
*(source)* come from the package's source code because its README does not document them.

### `react-truncate` (`<Truncate>`)

| `react-truncate` | `react-text-ellipsis-clamp` |
| --- | --- |
| `lines={3}` | `maxLines={3}` |
| `lines={false}` (no clipping) | `expanded` (controlled) |
| `ellipsis={<span>… <a>Read more</a></span>}` | `expandable` + `expandText` / `renderToggle` (+ `inlineToggle` for plain text) |
| `trimWhitespace` | built in for JS modes; not applicable to the CSS clamp |
| `width={300}` | not needed (`ResizeObserver`); set a CSS `width` if you want a fixed one |
| `onTruncate={(t) => …}` (called on every render) | `onTruncateChange={(t) => …}` (once per change) |

### `react-lines-ellipsis` (`<LinesEllipsis>`)

| `react-lines-ellipsis` | `react-text-ellipsis-clamp` |
| --- | --- |
| `text='…'` | `children` |
| `maxLine={3}` | `maxLines={3}` |
| `ellipsis='...'` | `ellipsisText='...'` in JS modes; the CSS clamp draws `…` |
| `basedOn='words'` | `wordBoundary` |
| `trimRight` | built in |
| `component='p'` | `as='p'` |
| `onReflow={({ clamped }) => …}` | `onTruncateChange={(clamped) => …}` |
| `isClamped()` (instance method) | `useTruncation(ref).isTruncated` or `onTruncateChange` |
| `responsiveHOC()` | not needed (`ResizeObserver` built in) |
| `HTMLEllipsis` + `unsafeHTML` | pass JSX children (the CSS end clamp keeps markup; HTML strings are not accepted) |

### `react-truncate-markup` (`<TruncateMarkup>`)

| `react-truncate-markup` | `react-text-ellipsis-clamp` |
| --- | --- |
| `lines={2}` | `maxLines={2}` |
| JSX children | JSX children (CSS end clamp, markup preserved) |
| `ellipsis` (string / JSX / function) | `expandable` + `renderToggle`; JS modes use `ellipsisText` (string only) |
| `tokenize='words'` | `wordBoundary` (plain-text children) |
| `onTruncate={(wasTruncated) => …}` (mount only) | `onTruncateChange={(isTruncated) => …}` (every change) |
| `lineHeight` | not needed (read from the computed style) |
| `<TruncateMarkup.Atom>` | no equivalent (the CSS clamp never splits elements) |

### `react-text-truncate` (`<TextTruncate>`)

| `react-text-truncate` | `react-text-ellipsis-clamp` |
| --- | --- |
| `text='…'` | `children` |
| `line={1}` | `maxLines={1}` |
| `element='span'` | `as='span'` |
| `truncateText='…'` | `ellipsisText='…'` (JS modes) |
| `textTruncateChild={<a href='#'>Read on</a>}` | `expandable` + `inlineToggle` (+ `expandText` / `renderToggle`) |
| `onTruncated` *(source)* | `onTruncateChange` |
| `containerClassName` *(source)* | `className` |

---

## Development & Bundle Size

- **ESM (`dist/index.mjs`):** ~9.9 KB minified (~4.5 KB gzipped)
- **CJS (`dist/index.cjs`):** ~10.0 KB minified (~4.5 KB gzipped)
- Budgets live in `.bundlesizerc.json` and are enforced by `npm run size:check` (run after `npm run build`; CI runs it)
- **Dependencies:** 0 runtime dependencies
- Development needs Node.js `^20.19 || ^22.13 || >=24`; CI runs the unit tests on Node 22, 24 and 26 (the published package supports Node.js >= 18; CI smoke-tests it on 18, 24 and 26)

```bash
npm ci
npm run typecheck
npm run lint
npm test            # or: npm run test:coverage (enforces coverage thresholds, used in CI)
npm run build
npm run size:check
npm run smoke:react # packs the tarball and imports/renders it with React 16.14, 17, 18, 19
```
