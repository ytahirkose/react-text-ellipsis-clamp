import * as React from 'react';
import {
  useMemo,
  useState,
  useRef,
  useCallback,
  forwardRef
} from 'react';

import {
  getOwnerWindow,
  isZeroBox,
  observeResize,
  useIsomorphicLayoutEffect,
  useTruncateReporter,
  useTruncation
} from './useTruncation';

// Intrinsic tag names, derived without the `React.JSX` namespace so the published types also work
// with older `@types/react` releases (and with @types/react 19, which dropped the global JSX).
type IntrinsicEl = Extract<React.ElementType, string>;

const EMPTY_STRINGS: string[] = [];

const BASE_TOGGLE_STYLE: React.CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  margin: 0,
  font: 'inherit',
  whiteSpace: 'nowrap',
  // Copying the text must not append the toggle label.
  userSelect: 'none',
  WebkitUserSelect: 'none'
};

const getRect = (el: HTMLElement): DOMRect | null =>
  typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;

const parsePx = (value: string): number => parseFloat(value) || 0;

// React 19 renders bigint children as text.
const isTextPrimitive = (v: unknown): v is string | number | bigint =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint';

// React 18+ provides hydration-safe useId(); React 16.14–17 fall back to explicit `id` prop only.
const useReactId = (React as { useId?: () => string }).useId;
const useSafeId: () => string | undefined =
  typeof useReactId === 'function' ? useReactId : () => undefined;

// The visible shortened copy is decorative (screen readers get the full-text span). Making it
// unselectable means a selection / copy of the element yields the full original text once.
const SHORTENED_STYLE: React.CSSProperties = { userSelect: 'none', WebkitUserSelect: 'none' };

// Inline-by-default tags. JS truncation needs a block box: inline boxes report zero client/scroll
// sizes and are never observed by ResizeObserver, so they would never truncate.
const INLINE_TAGS = new Set(
  ('a abbr b bdi bdo big cite code data del dfn em font i ins kbd label mark nobr output q ruby s ' +
    'samp small span strong sub sup time tt u var').split(' ')
);

const VISUALLY_HIDDEN_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0
};

// Typography-related computed properties copied onto the off-screen measurement probe so that
// it wraps text exactly like the real element.
const PROBE_TEXT_PROPERTIES = (
  'font-family font-size font-weight font-style font-variant font-stretch font-kerning ' +
  'font-feature-settings font-variation-settings font-optical-sizing font-size-adjust ' +
  'letter-spacing word-spacing line-height text-transform text-indent text-rendering ' +
  'tab-size word-break overflow-wrap line-break hyphens white-space direction unicode-bidi ' +
  'writing-mode text-orientation text-wrap-style hyphenate-character ' +
  'text-autospace text-spacing-trim'
).split(' ');

// Box properties copied (with the typography above) from the rendered inline toggle onto its clone in
// the probe: the clone lives under <body>, where rules such as `.card button` no longer match.
const TOGGLE_BOX_PROPERTIES = (
  'display box-sizing width height min-width min-height padding margin border-width border-style ' +
  'vertical-align gap'
).split(' ');

function copyStyles(from: CSSStyleDeclaration, to: HTMLElement, properties: string[]): void {
  for (const prop of properties) {
    const value = from.getPropertyValue?.(prop);
    if (value) to.style.setProperty(prop, value);
  }
}

declare const process: { env: { NODE_ENV?: string } };

const warned = new Set<string>();
function devWarn(message: string): void {
  // Literal `process.env.NODE_ENV` so bundlers can replace it; without a `process` shim (browser
  // builds that do not define it) the ReferenceError keeps the warning silent.
  try {
    if (process.env.NODE_ENV === 'production' || warned.has(message)) return;
  } catch {
    return;
  }
  warned.add(message);
  globalThis.console?.warn(`[react-text-ellipsis-clamp] ${message}`);
}

/**
 * Truncation strategy.
 * - `'end'`: CSS `line-clamp` (keeps rich children, zero JS truncation work).
 * - `'middle'`: keeps a prefix and a suffix (`report-q4…final.pdf`); JS binary search, plain text only.
 * - `'start'`: keeps the tail (`…/src/components/Button.tsx`); JS binary search, plain text only.
 */
export type EllipsisMode = 'end' | 'middle' | 'start';

/** Arguments passed to {@link EllipsisProps.renderToggle}. */
export type EllipsisToggleRenderProps = {
  /** Current expanded state. */
  expanded: boolean;
  /** Flip the expanded state (respects controlled `expanded` + `onExpandChange`). */
  toggle: () => void;
  /** Whether the collapsed content overflows `maxLines`. */
  isTruncated: boolean;
  /**
   * Accessibility wiring for a custom toggle: spread it on your `<button>` to get `type`,
   * `onClick`, `aria-expanded` and (for sibling toggles) `aria-controls` pointing at the text.
   * @example renderToggle={({ toggleProps, expanded }) => <button {...toggleProps}>{expanded ? 'Less' : 'More'}</button>}
   */
  toggleProps: {
    type: 'button';
    onClick: () => void;
    'aria-expanded': boolean;
    'aria-controls'?: string;
  };
};

/**
 * Props for {@link Ellipsis}. `T` is the rendered intrinsic tag (`as`), so all of that element's
 * native attributes (`onClick`, `href`, `aria-*`, `data-*`, …) are accepted and type-checked.
 */
export type EllipsisProps<T extends IntrinsicEl = 'div'> = {
  /**
   * Number of lines to show before truncating. Floored; values `< 1` become `1`, non-finite → `2`.
   * @default 2
   */
  maxLines?: number;
  /**
   * Truncation strategy. `'middle'` / `'start'` need plain string/number children.
   * @default 'end'
   */
  mode?: EllipsisMode;
  /**
   * Share of the kept characters placed before the ellipsis in `mode="middle"` (clamped `0.1..0.9`).
   * @default 0.55
   */
  middleRatio?: number;
  /**
   * Ellipsis string inserted by JS truncation (`mode="middle" | "start"`, `wordBoundary`,
   * `inlineToggle`). The CSS clamp (`mode="end"`) always uses the browser's own `…`.
   * @default '...'
   */
  ellipsisText?: string;
  /**
   * Snap JS truncation cuts to whitespace when possible (falls back to grapheme cuts for unbroken
   * words). In `mode="end"` this switches from the CSS clamp to JS truncation.
   * @default false
   */
  wordBoundary?: boolean;
  /**
   * With `expandable`, render the toggle inline at the end of the last visible line
   * (`"…text… Show more"`) instead of below the block. Uses JS truncation; plain text only.
   * @default false
   */
  inlineToggle?: boolean;
  /**
   * Render a "Show more" / "Show less" toggle. It is shown only when the text overflows (or before
   * the first measurement, e.g. during SSR) unless `alwaysShowToggle` is set.
   * @default false
   */
  expandable?: boolean;
  /** Controlled expanded state. Leave `undefined` for uncontrolled mode (`defaultExpanded`). */
  expanded?: boolean;
  /**
   * Initial expanded state in uncontrolled mode.
   * @default false
   */
  defaultExpanded?: boolean;
  /** Called with the next expanded state when the toggle is activated (controlled and uncontrolled). */
  onExpandChange?: (expanded: boolean) => void;
  /** Called once per change of the overflow state (never for the initial `false`; StrictMode-safe). */
  onTruncateChange?: (isTruncated: boolean) => void;
  /**
   * Label of the default toggle while collapsed.
   * @default 'Show more'
   */
  expandText?: React.ReactNode;
  /**
   * Label of the default toggle while expanded.
   * @default 'Show less'
   */
  collapseText?: React.ReactNode;
  /** Render your own toggle. Spread `toggleProps` on a `<button>` to keep it accessible. */
  renderToggle?: (props: EllipsisToggleRenderProps) => React.ReactNode;
  /**
   * Show the toggle even when the text fits.
   * @default false
   */
  alwaysShowToggle?: boolean;
  /**
   * `true`: native `title` with the full text while truncated and collapsed. A string: always use
   * that string as `title`. An explicit `title` prop wins over both.
   * @default false
   */
  tooltip?: boolean | string;
  /** `className` for the default toggle button. */
  toggleClassName?: string;
  /** Inline styles merged over the default toggle button styles. */
  toggleStyle?: React.CSSProperties;
  /**
   * Set to `true` while text is still arriving (LLM tokens). The component then stays on the CSS
   * clamp (even for JS modes), checks overflow at most once per animation frame, and measures one
   * last time when this turns `false`.
   * @default false
   */
  streaming?: boolean;
  /** Native `title`; overrides `tooltip`. */
  title?: string;
  /**
   * Intrinsic element to render. In JS modes (`mode="middle" | "start"`, `wordBoundary`,
   * `inlineToggle`) inline tags (`span`, `a`, `code`, …) are rendered with `display: block`
   * because an inline box cannot be measured; pass `style={{ display: 'inline-block', width }}` to override.
   * @default 'div'
   */
  as?: T;
  /** Content. Plain strings/numbers enable every mode; rich JSX is end-clamped with CSS. */
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, 'children'>;

type EllipsisComponent = (<T extends IntrinsicEl = 'div'>(
  props: EllipsisProps<T> & { ref?: React.Ref<HTMLElement> }
) => React.ReactElement | null) & {
  displayName?: string;
};

function extractTextContent(node: React.ReactNode): string {
  if (isTextPrimitive(node)) return String(node);
  if (Array.isArray(node)) return node.map(extractTextContent).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return '';
}

function signature(node: React.ReactNode): unknown {
  if (Array.isArray(node)) return node.map(signature);
  if (!React.isValidElement(node)) {
    if (node == null || typeof node === 'boolean') return '';
    if (isTextPrimitive(node)) return String(node);
    throw node; // portals, iterables, promises, …
  }
  // Components (function/class, memo, forwardRef, lazy, context) can render different text with
  // identical props (context, stores, module state), so only host elements and fragments are
  // compared by value.
  if (typeof node.type !== 'string' && node.type !== React.Fragment) throw node;
  const { children, ...props } = node.props as Record<string, unknown>;
  return [node.type === React.Fragment ? 0 : node.type, props, signature(children as React.ReactNode)];
}

/**
 * A string that changes whenever the rendered text or host-element structure of `node` may change,
 * used only to decide when to re-measure (children are always rendered as given). `null` when the
 * tree contains anything else (components, portals, …): the caller then falls back to the
 * `children` identity, i.e. re-measures on every render. Built with JSON so text can never collide
 * with the structure; functions (event handlers) and React 19 `ref` props are left out, style
 * objects are compared by value.
 */
function contentKeyOf(node: React.ReactNode): string | null {
  try {
    return JSON.stringify(signature(node), (name, value) => (name === 'ref' ? undefined : value));
  } catch {
    return null;
  }
}

function clampMiddleRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.55;
  return Math.min(0.9, Math.max(0.1, ratio));
}

type GraphemeSegmenter = {
  segment(input: string): Iterable<{ segment: string }>;
};

type GraphemeSegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity?: 'grapheme' | 'word' | 'sentence' }
) => GraphemeSegmenter;

let cachedSegmenterCtor: GraphemeSegmenterCtor | undefined;
let cachedSegmenter: GraphemeSegmenter | null = null;

function splitGraphemes(text: string): string[] {
  const SegmenterCtor = (Intl as { Segmenter?: GraphemeSegmenterCtor }).Segmenter;
  if (typeof SegmenterCtor === 'function') {
    if (cachedSegmenterCtor !== SegmenterCtor || !cachedSegmenter) {
      cachedSegmenterCtor = SegmenterCtor;
      cachedSegmenter = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    }
    return Array.from(cachedSegmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

const isWs = (unit: string): boolean => /^\s+$/.test(unit);

function snapWord(g: string[], idx: number, fromStart: boolean): number {
  const len = g.length;
  if (idx <= 0 || idx >= len || isWs(g[idx]) || (fromStart && isWs(g[idx - 1]))) return idx;
  const step = fromStart ? -1 : 1;
  let anchor = -1;
  for (let i = fromStart ? len - 1 : 0; fromStart ? i > idx : i < idx; i += step) {
    if (!isWs(g[i])) {
      anchor = i;
      break;
    }
  }
  if (anchor < 0) return idx;
  for (let i = fromStart ? idx : idx - 1; fromStart ? i < anchor : i > anchor; i -= step) {
    if (isWs(g[i])) return fromStart ? i + 1 : i;
  }
  return idx;
}

const joinSlice = (g: string[], start: number, end?: number): string => g.slice(start, end).join('');

function formatTruncatedText(
  mode: EllipsisMode,
  graphemes: string[],
  originalText: string,
  totalUnits: number,
  ratio: number,
  ellipsisText: string,
  wordBoundary: boolean
): string {
  if (totalUnits >= graphemes.length) return originalText;
  if (totalUnits <= 0) return ellipsisText;
  const snap = (idx: number, fromStart: boolean) => (wordBoundary ? snapWord(graphemes, idx, fromStart) : idx);
  if (mode === 'middle') {
    const prefixLen = Math.round(totalUnits * ratio);
    const suffixStart = graphemes.length - (totalUnits - prefixLen);
    return (
      joinSlice(graphemes, 0, snap(prefixLen, false)).trimEnd() +
      ellipsisText +
      joinSlice(graphemes, snap(suffixStart, true)).trimStart()
    );
  }
  if (mode === 'start') {
    return ellipsisText + joinSlice(graphemes, snap(graphemes.length - totalUnits, true)).trimStart();
  }
  return joinSlice(graphemes, 0, snap(totalUnits, false)).trimEnd() + ellipsisText;
}

const EllipsisImpl = forwardRef<HTMLElement, EllipsisProps<IntrinsicEl>>(
  (
    {
      maxLines = 2,
      mode = 'end',
      middleRatio = 0.55,
      ellipsisText = '...',
      wordBoundary = false,
      inlineToggle = false,
      expandable = false,
      expanded: controlledExpanded,
      defaultExpanded = false,
      onExpandChange,
      onTruncateChange,
      expandText = 'Show more',
      collapseText = 'Show less',
      renderToggle,
      alwaysShowToggle = false,
      tooltip = false,
      toggleClassName,
      toggleStyle,
      streaming = false,
      as = 'div',
      style,
      title,
      id,
      children,
      ...rest
    },
    forwardedRef
  ) => {
    const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
    // `null` until a JS mode has measured; the CSS-clamp result stands in until then, so the overflow
    // state does not flip to `false` and back when `streaming` ends.
    const [measuredTruncated, setMeasuredTruncated] = useState<boolean | null>(null);
    const [hasMeasuredSize, setHasMeasuredSize] = useState(false);
    const [truncatedText, setTruncatedText] = useState<string | null>(null);

    const innerRef = useRef<HTMLElement | null>(null);
    const toggleMeasureRef = useRef<HTMLElement | null>(null);

    const autoId = useSafeId();
    const isControlled = controlledExpanded !== undefined;
    const isExpanded = isControlled ? controlledExpanded : uncontrolledExpanded;
    const normalizedMaxLines = Number.isFinite(maxLines) ? Math.max(1, Math.floor(maxLines)) : 2;
    const clampedRatio = clampMiddleRatio(middleRatio);

    // JS (binary-search) truncation renders a plain string, which would flatten any markup in
    // `children`. Only use it for plain string/number children; otherwise fall back to the CSS
    // end clamp (and a sibling toggle) so links, <strong>, etc. are preserved.
    // During streaming=true, stay on zero-jitter CSS line-clamp until streaming finishes.
    const childArray = useMemo(
      () => (isTextPrimitive(children) ? null : React.Children.toArray(children)),
      [children]
    );
    const plainTextChildren = !childArray || childArray.every(isTextPrimitive);
    const wantsMeasuredTruncation =
      mode === 'middle' ||
      mode === 'start' ||
      (inlineToggle && expandable) ||
      (wordBoundary && mode === 'end');
    const usesMeasuredTruncation = !streaming && wantsMeasuredTruncation && plainTextChildren;
    const effectiveInlineToggle = inlineToggle && usesMeasuredTruncation;

    if (!streaming && wantsMeasuredTruncation && !plainTextChildren) {
      devWarn('JS modes need plain string children; using CSS clamp.');
    }

    const hasContent = childArray ? childArray.some((child) => child !== '') : children !== '';
    const needsPlainText = usesMeasuredTruncation || tooltip === true;
    const plainText = useMemo(
      () => (needsPlainText ? extractTextContent(children) : ''),
      [needsPlainText, children]
    );
    const graphemes = useMemo(
      () => (usesMeasuredTruncation && plainText ? splitGraphemes(plainText) : EMPTY_STRINGS),
      [usesMeasuredTruncation, plainText]
    );
    const expandLabelText = useMemo(
      () => extractTextContent(expandText) || 'Show more',
      [expandText]
    );

    const setRefs = useCallback(
      (node: HTMLElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          const cleanup = forwardedRef(node) as unknown;
          if (typeof cleanup === 'function') {
            return () => {
              innerRef.current = null;
              (cleanup as () => void)();
            };
          }
        } else if (forwardedRef) {
          (forwardedRef as { current: HTMLElement | null }).current = node;
        }
        return undefined;
      },
      [forwardedRef]
    );

    const setToggleMeasureRef = useCallback((node: HTMLElement | null) => {
      toggleMeasureRef.current = node;
    }, []);

    const toggle = useCallback(() => {
      const next = !isExpanded;
      if (!isControlled) {
        setUncontrolledExpanded(next);
      }
      onExpandChange?.(next);
    }, [isExpanded, isControlled, onExpandChange]);

    // Stable key so inline toggleStyle objects don't trigger a full re-measure every render.
    const toggleStyleRef = useRef(toggleStyle);
    toggleStyleRef.current = toggleStyle;
    const toggleStyleKey = useMemo<string | Record<string, never>>(() => {
      try {
        return JSON.stringify(toggleStyle ?? null);
      } catch {
        return {};
      }
    }, [toggleStyle]);

    const shouldMeasure =
      usesMeasuredTruncation || expandable || onTruncateChange !== undefined || tooltip === true;

    // Re-measure when the content or its styling may have changed (a new font size does not resize a
    // clamped box with a fixed line height), not whenever `children` gets a new identity
    // (arrays and element trees are re-created on every parent render, and each measurement forces
    // a synchronous layout).
    const hookEnabled = shouldMeasure && !isExpanded && !usesMeasuredTruncation && hasContent;
    const className = (rest as { className?: string }).className;
    const contentKey = useMemo(
      () =>
        hookEnabled
          ? (contentKeyOf(
              <div className={className} style={style}>
                {children}
              </div>
            ) ?? {})
          : undefined,
      [hookEnabled, children, className, style]
    );

    const hookTruncation = useTruncation(innerRef, {
      maxLines: normalizedMaxLines,
      streaming,
      disabled: !hookEnabled,
      contentKey
    });

    const isTruncated = hasContent
      ? usesMeasuredTruncation
        ? (measuredTruncated ?? hookTruncation.isTruncated)
        : shouldMeasure && !hookTruncation.hasMeasured
          ? measuredTruncated === true
          : hookTruncation.isTruncated
      : false;
    const effectiveHasMeasured = hasContent
      ? usesMeasuredTruncation
        ? hasMeasuredSize
        : hookTruncation.hasMeasured
      : true;

    const showToggle =
      expandable &&
      (alwaysShowToggle || (hasContent && (isExpanded || !effectiveHasMeasured || isTruncated)));

    // Notify truncation changes from an effect (never from inside a state updater, which React
    // may invoke twice in StrictMode / concurrent rendering).
    useTruncateReporter(isTruncated, onTruncateChange);

    useIsomorphicLayoutEffect(() => {
      if (!shouldMeasure || isExpanded) {
        return;
      }

      if (!usesMeasuredTruncation) {
        setTruncatedText(null);
        if (hookTruncation.hasMeasured) setMeasuredTruncated(null);
        return;
      }

      const done = (text: string | null, truncated = false) => {
        setHasMeasuredSize(true);
        setTruncatedText(text);
        setMeasuredTruncated(truncated);
      };

      if (!hasContent) {
        done(null);
        return;
      }

      const el = innerRef.current;
      if (!el) {
        return;
      }

      const measure = () => {
        if (isZeroBox(el)) {
          if (el.getClientRects?.().length) devWarn('JS modes need a block box.');
          setHasMeasuredSize(false);
          return;
        }

        if (!plainText) {
          done(null);
          return;
        }

        const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
        if (!doc) {
          return;
        }

        const ownerWin = getOwnerWindow(el);
        const computed =
          typeof ownerWin?.getComputedStyle === 'function'
            ? ownerWin.getComputedStyle(el)
            : el.style;

        const padX = parsePx(computed.paddingLeft) + parsePx(computed.paddingRight);
        const borderX = parsePx(computed.borderLeftWidth) + parsePx(computed.borderRightWidth);
        // The computed `width` is the used width in layout px: subpixel-precise and unaffected by CSS
        // transforms and `zoom` (a dialog opening with `scale(.9)`), which the rect includes. The
        // rect / offsetWidth are fallbacks for hosts that do not resolve it.
        const cssWidth = parsePx(computed.width);
        const rect = getRect(el)?.width ?? 0;
        const offsetW = el.offsetWidth;
        const outerWidth = offsetW > 0 && Math.abs(rect - offsetW) > 1 ? offsetW : rect;
        const rawContentWidth =
          cssWidth > 0
            ? cssWidth - (computed.boxSizing === 'border-box' ? padX + borderX : 0)
            : outerWidth > 0
              ? outerWidth - padX - borderX
              : el.clientWidth - padX;
        const contentWidth = Math.max(0, rawContentWidth || el.clientWidth);

        const probe = doc.createElement('div');
        probe.setAttribute('aria-hidden', 'true');
        // Hyphenation dictionaries and CJK line breaking depend on the content language, which the
        // probe (mounted on <body>) would not otherwise inherit. (`dir` needs no copy: the computed
        // `direction` / `unicode-bidi` are copied below and inline styles override the attribute.)
        // `lang=""` means "unknown language" and must be kept too.
        const lang = el.closest('[lang]')?.getAttribute('lang');
        if (lang != null) probe.lang = lang;
        probe.style.cssText =
          'display:block;position:absolute;visibility:hidden;' +
          'top:-9999px;left:-9999px;box-sizing:border-box;padding:0;border:0;margin:0;' +
          'min-width:0;max-width:none;height:auto;max-height:none;overflow:visible;transform:none;' +
          `width:${contentWidth > 0 ? `${contentWidth}px` : 'auto'}`;
        copyStyles(computed as CSSStyleDeclaration, probe, PROBE_TEXT_PROPERTIES);

        // Mount on <body> rather than next to the element so descendant/sibling selectors that
        // target the element's parent (e.g. `.card > div`) can't restyle the probe; every
        // typography property that affects wrapping is copied above from the computed style.
        const mountTarget = doc.body || el.parentElement;
        if (!mountTarget) {
          return;
        }
        mountTarget.appendChild(probe);

        try {
          const textNode = doc.createTextNode('M');
          probe.style.whiteSpace = 'nowrap';
          probe.appendChild(textNode);
          const probeRect = getRect(probe);
          const probeLineH = probeRect?.height || probe.offsetHeight;
          const parsedLineH = parseFloat(computed.lineHeight);
          let singleLineH =
            probeLineH > 0
              ? probeLineH
              : Number.isFinite(parsedLineH) && parsedLineH > 0
                ? parsedLineH
                : 0;
          // Pin the measured line height: with `line-height: normal` a line holding a fallback-font
          // glyph (emoji, some CJK / Arabic) is taller than the "M" line, which counted as an extra
          // line and over-truncated. Line height never changes where text wraps.
          // Rect sizes include a page-level `zoom` / transform on <html> / <body> (the probe's
          // ancestors), CSS lengths do not: pin in layout px (rect / scale, the scale read from the
          // probe's own fixed width), then re-read so every height compared below is a rect height.
          if (probeLineH > 0) {
            const rectW = probeRect?.width ?? 0;
            const scale = contentWidth > 0 && rectW > 0 ? rectW / contentWidth : 1;
            probe.style.lineHeight = `${probeLineH / scale}px`;
            singleLineH = getRect(probe)?.height || singleLineH;
          }

          let toggleProbeNode: HTMLElement | null = null;
          let spaceNode: Text | null = null;
          if (effectiveInlineToggle && expandable) {
            spaceNode = doc.createTextNode(' ');
            const toggleNode = toggleMeasureRef.current;
            if (toggleNode) {
              toggleProbeNode = toggleNode.cloneNode(true) as HTMLElement;
              toggleProbeNode.removeAttribute('id');
              const clones = [toggleProbeNode, ...toggleProbeNode.querySelectorAll<HTMLElement>('*')];
              [toggleNode, ...toggleNode.querySelectorAll<HTMLElement>('*')].forEach((node, i) => {
                const styles = ownerWin?.getComputedStyle?.(node);
                if (styles) {
                  copyStyles(styles, clones[i], PROBE_TEXT_PROPERTIES);
                  copyStyles(styles, clones[i], TOGGLE_BOX_PROPERTIES);
                }
              });
            } else {
              const btn = doc.createElement('button');
              btn.type = 'button';
              btn.textContent = expandLabelText;
              if (toggleClassName) btn.className = toggleClassName;
              Object.assign(btn.style, BASE_TOGGLE_STYLE, { display: 'inline' }, toggleStyleRef.current);
              toggleProbeNode = btn;
            }
          }

          let lineWithToggleH = singleLineH;
          if (singleLineH > 0 && toggleProbeNode && spaceNode) {
            probe.appendChild(spaceNode);
            probe.appendChild(toggleProbeNode);
            lineWithToggleH = Math.max(
              singleLineH,
              getRect(probe)?.height || probe.offsetHeight
            );
            probe.removeChild(spaceNode);
            probe.removeChild(toggleProbeNode);
          }

          probe.style.whiteSpace = computed.whiteSpace || '';
          // The rounding tolerance is in rect px: never more than half a line, or a page scaled
          // to a few percent (an entrance animation) would allow whole extra lines.
          const maxHeight = (lastLineH: number) =>
            singleLineH > 0
              ? singleLineH * (normalizedMaxLines - 1) + lastLineH + Math.min(1, singleLineH / 2)
              : el.clientHeight > 0
                ? el.clientHeight + 1
                : Number.POSITIVE_INFINITY;

          const checkWidth = contentWidth > 0;
          // Line-box height, in the same coordinate space as singleLineH (both from the rect):
          // scrollHeight also counts glyphs that stick out of tight or pinned line boxes.
          // The text-only check uses the text line height for the last line, never the toggle's.
          const doesOverflow = (lastLineH = lineWithToggleH) =>
            (getRect(probe)?.height || probe.scrollHeight) > maxHeight(lastLineH) ||
            (checkWidth && probe.scrollWidth > contentWidth + 1);

          textNode.data = plainText;
          const overflowsSelf = doesOverflow(singleLineH);

          if (!overflowsSelf && !(effectiveInlineToggle && expandable && alwaysShowToggle)) {
            done(null);
            return;
          }

          if (toggleProbeNode && spaceNode) {
            probe.appendChild(spaceNode);
            probe.appendChild(toggleProbeNode);
            if (!overflowsSelf && !doesOverflow()) {
              done(null);
              return;
            }
          }

          let lo = 0;
          let hi = graphemes.length;
          let best = 0;

          const formatCandidate = (count: number): string =>
            formatTruncatedText(
              mode,
              graphemes,
              plainText,
              count,
              clampedRatio,
              ellipsisText,
              wordBoundary
            );

          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            textNode.data = formatCandidate(mid);
            if (!doesOverflow()) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }

          const finalString = best >= graphemes.length ? plainText : formatCandidate(best);
          done(finalString, overflowsSelf || finalString !== plainText);
        } finally {
          mountTarget.removeChild(probe);
        }
      };

      measure();
      return observeResize(el, measure);
    }, [
      as,
      shouldMeasure,
      isExpanded,
      usesMeasuredTruncation,
      normalizedMaxLines,
      mode,
      clampedRatio,
      ellipsisText,
      wordBoundary,
      effectiveInlineToggle,
      expandable,
      alwaysShowToggle,
      plainText,
      graphemes,
      expandLabelText,
      toggleClassName,
      toggleStyleKey,
      hasContent,
      showToggle,
      hookTruncation.hasMeasured
    ]);

    const Tag = as as React.ElementType;

    const blockTag = INLINE_TAGS.has(as);
    const clampStyle = useMemo<React.CSSProperties | undefined>(() => {
      if (usesMeasuredTruncation) {
        // JS modes measure the element's own width: it needs a block box (inline tags), and
        // `min-width: 0` lets flex/grid items shrink below the full text. User styles win.
        // (An inline-block box would shrink to the truncated text and never grow back.)
        const base: React.CSSProperties = {};
        if (blockTag) base.display = 'block';
        if (!isExpanded) {
          base.minWidth = 0;
          if (hasMeasuredSize) base.overflow = 'hidden';
        }
        return { ...base, ...style };
      }
      if (isExpanded) {
        return style;
      }
      return {
        display: '-webkit-box',
        // Not the unprefixed `lineClamp`: where it is supported (WebKit 27) the hidden lines leave
        // the layout, so overflow is undetectable and copy / find-in-page lose the hidden text.
        WebkitLineClamp: normalizedMaxLines,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        ...style
      };
    }, [isExpanded, usesMeasuredTruncation, hasMeasuredSize, normalizedMaxLines, style, blockTag]);

    const resolvedTitle =
      title ??
      (typeof tooltip === 'string'
        ? tooltip
        : tooltip === true && !isExpanded && isTruncated && plainText
          ? plainText
          : undefined);

    const contentId = id ?? (expandable && !effectiveInlineToggle ? autoId : undefined);

    const toggleProps: EllipsisToggleRenderProps['toggleProps'] = {
      type: 'button',
      onClick: toggle,
      'aria-expanded': isExpanded,
      'aria-controls': effectiveInlineToggle ? undefined : contentId
    };
    const customToggle =
      showToggle && renderToggle
        ? renderToggle({ expanded: isExpanded, toggle, isTruncated, toggleProps })
        : null;

    const toggleElement = showToggle
      ? renderToggle
        ? effectiveInlineToggle
          ? (
            <span
              ref={setToggleMeasureRef}
              style={{ display: 'inline', whiteSpace: 'nowrap' }}
            >
              {customToggle}
            </span>
          )
          : customToggle
        : (
          <button
            ref={setToggleMeasureRef}
            {...toggleProps}
            className={toggleClassName}
            style={{
              ...BASE_TOGGLE_STYLE,
              margin: effectiveInlineToggle ? 0 : '.25rem 0 0 0',
              display: effectiveInlineToggle ? 'inline' : undefined,
              whiteSpace: effectiveInlineToggle ? 'nowrap' : undefined,
              cursor: 'pointer',
              textDecoration: 'underline',
              ...toggleStyle
            }}
          >
            {isExpanded ? collapseText : expandText}
          </button>
        )
      : null;

    const showsTruncatedString =
      !isExpanded &&
      usesMeasuredTruncation &&
      truncatedText !== null &&
      truncatedText !== plainText;

    // When JS truncation replaces the text, expose the full text to assistive technology via a
    // visually-hidden copy and hide the shortened string from screen readers.
    const renderedBody = showsTruncatedString ? (
      <>
        <span aria-hidden="true" style={SHORTENED_STYLE}>
          {truncatedText}
        </span>
        {/* Positioned inline wrapper: gives the absolutely positioned copy a local containing
            block, so it neither joins every layout of the page root nor extends page scrolling. */}
        <span style={{ position: 'relative', padding: 0, margin: 0 }}>
          <span data-ellipsis-full-text="" style={VISUALLY_HIDDEN_STYLE}>
            {plainText}
          </span>
        </span>
      </>
    ) : (
      children
    );

    const content = (
      <Tag
        ref={setRefs}
        id={contentId}
        style={clampStyle}
        title={resolvedTitle}
        data-truncated={isTruncated && !isExpanded ? 'true' : undefined}
        data-expanded={isExpanded ? 'true' : undefined}
        {...rest}
      >
        {renderedBody}
        {effectiveInlineToggle && toggleElement ? ' ' : null}
        {effectiveInlineToggle ? toggleElement : null}
      </Tag>
    );

    if (expandable && !effectiveInlineToggle) {
      return (
        <>
          {content}
          {toggleElement}
        </>
      );
    }

    return content;
  }
);

EllipsisImpl.displayName = 'Ellipsis';

/**
 * Multi-line text clamp with optional expand/collapse toggle.
 *
 * - Default (`mode="end"`): pure CSS `line-clamp`; any children (links, `<strong>`, …) are kept.
 * - `mode="middle" | "start"`, `wordBoundary`, `inlineToggle`: grapheme-safe JS binary search
 *   against an off-screen probe (plain string/number children only).
 * - `streaming`: safe for LLM token streams (rAF-coalesced, no per-token JS truncation).
 *
 * The rendered element gets `data-truncated="true"` while collapsed content overflows (measured only
 * when `expandable`, `tooltip` or `onTruncateChange` is set, or in a JS mode) and
 * `data-expanded="true"` while expanded. The forwarded `ref` points at it. Sibling toggles are rendered *after* the element (not inside the
 * clipped box) and wired with `aria-expanded` / `aria-controls`.
 *
 * @example
 * <Ellipsis as="p" maxLines={3} expandable tooltip>{description}</Ellipsis>
 * @example
 * <Ellipsis mode="middle" maxLines={1}>{fileName}</Ellipsis>
 * @example
 * <Ellipsis maxLines={4} expandable streaming={isStreaming}>{answerText}</Ellipsis>
 */
export const Ellipsis = EllipsisImpl as unknown as EllipsisComponent;
