# react-text-ellipsis-clamp

A React component that cuts text to a number of lines and shows a "Show more" button only when something was cut. It can also shorten the middle or the start of a string, for file names and paths.

[![npm](https://img.shields.io/npm/v/react-text-ellipsis-clamp.svg)](https://www.npmjs.com/package/react-text-ellipsis-clamp)
[![CI](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-yellow.svg)](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/LICENSE)

[Live demo](https://ytahirkose.github.io/react-text-ellipsis-clamp/) · [Guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/CHANGELOG.md)

## Install

```bash
npm install react-text-ellipsis-clamp
```

It works with React 16.14 to 19, has no runtime dependencies, and is about 5 kB gzipped.

## Usage

```tsx
import { Ellipsis } from 'react-text-ellipsis-clamp';

export function Summary({ text }: { text: string }) {
  return (
    <Ellipsis as="p" maxLines={3} expandable>
      {text}
    </Ellipsis>
  );
}
```

The button appears when the text is longer than three lines. It goes away again if the container grows and the text fits.

### File names and paths

```tsx
<Ellipsis mode="middle" maxLines={1}>quarterly-report-2026-final-signed.pdf</Ellipsis>
<Ellipsis mode="start" maxLines={1}>/workspace/packages/app/src/components/Button.tsx</Ellipsis>
```

The first keeps both ends of the name, the second keeps the end of the path. Emoji and combined characters are never split.

### Button on the last line

```tsx
<Ellipsis maxLines={2} expandable inlineToggle>{text}</Ellipsis>
```

### Text that is still streaming

```tsx
<Ellipsis maxLines={6} expandable streaming={isStreaming}>{text}</Ellipsis>
```

While `streaming` is true, overflow is checked at most once per frame. When it turns false, the text is measured one last time.

### Your own element

If you already clamp with CSS or Tailwind and only need to know whether text was cut, use the hook:

```tsx
import { useRef } from 'react';
import { useTruncation } from 'react-text-ellipsis-clamp';

export function Clamped({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { isTruncated } = useTruncation(ref, { contentKey: text });
  return (
    <p ref={ref} className="line-clamp-2" title={isTruncated ? text : undefined}>
      {text}
    </p>
  );
}
```

## Main props

| Prop | Default | What it does |
| --- | --- | --- |
| `maxLines` | `2` | Number of lines to keep |
| `mode` | `'end'` | Where to cut: `'end'`, `'middle'` or `'start'` |
| `expandable` | `false` | Show a "Show more" / "Show less" button when text is cut |
| `inlineToggle` | `false` | Put that button on the last line of text |
| `renderToggle` | — | Render your own button. Spread `toggleProps` on it to keep the ARIA attributes |
| `expanded`, `onExpandChange` | — | Control the open state yourself |
| `wordBoundary` | `false` | Cut between words |
| `streaming` | `false` | Set to true while text is still arriving |
| `tooltip` | `false` | Put the full text in `title` while it is cut |

The [guide](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/docs/GUIDE.md) lists every prop.

## When CSS is enough

If you only want text to stop after a few lines, you do not need this package:

```css
.summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
```

All current browsers support this. Use the package when you need the button, a way to know that text was cut, or a cut in the middle or at the start.

## Limits

- `mode="middle"`, `mode="start"`, `wordBoundary` and `inlineToggle` need plain text as children. With elements inside, the component uses the CSS clamp instead and warns in development.
- Those options measure in the browser, so server-rendered HTML contains the full text until React hydrates. The default mode is already clamped in the HTML.
- In a flex row, give the element `flex: 1 1 0` or a width. Otherwise it shrinks to the shortened text and does not grow back.
- Links inside the hidden lines of a clamped block can still receive keyboard focus, as with any CSS clamp.
- It cannot cut inside JSX at an exact character. `react-truncate-markup` does that.

## More

- [Security policy](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/SECURITY.md)
- For coding agents: [llms.txt](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms.txt) and [llms-full.txt](https://github.com/ytahirkose/react-text-ellipsis-clamp/blob/main/llms-full.txt)

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
