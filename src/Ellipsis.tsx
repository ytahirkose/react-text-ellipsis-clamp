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
  whiteSpace: 'nowrap'
};

const getRect = (el: HTMLElement): DOMRect | null =>
  typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;

const parsePx = (value: string): number => parseFloat(value) || 0;

const isTextPrimitive = (v: unknown): v is string | number =>
  typeof v === 'string' || typeof v === 'number';

// React 18+ provides hydration-safe useId(); React 16.14–17 fall back to explicit `id` prop only.
const useReactId = (React as { useId?: () => string }).useId;
const useSafeId: () => string | undefined =
  typeof useReactId === 'function' ? useReactId : () => undefined;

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
  'writing-mode text-orientation'
).split(' ');

let warnedRich = false;
function warnRichChildren(): void {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (env?.NODE_ENV === 'production' || warnedRich) return;
  warnedRich = true;
  globalThis.console?.warn(
    '[react-text-ellipsis-clamp] JS modes need plain string children; using CSS clamp.'
  );
}

export type EllipsisMode = 'end' | 'middle' | 'start';

export type EllipsisToggleRenderProps = {
  expanded: boolean;
  toggle: () => void;
  isTruncated: boolean;
};

export type EllipsisProps<T extends IntrinsicEl = 'div'> = {
  /** Number of lines to display before truncating (default: 2) */
  maxLines?: number;
  /** Truncation strategy: end-clamp, binary-searched middle truncation, or start truncation (default: "end") */
  mode?: EllipsisMode;
  /** Ratio of preserved prefix vs suffix when mode="middle" (default: 0.55, clamped 0.1..0.9) */
  middleRatio?: number;
  /** Custom ellipsis string inserted during JS binary-search truncation (default: "...") */
  ellipsisText?: string;
  /** Snap JS truncation cut boundaries to whitespace when available (default: false) */
  wordBoundary?: boolean;
  /** Place expand/collapse toggle inline on the final clamped line instead of below the block (default: false) */
  inlineToggle?: boolean;
  /** Whether to show an expand/collapse toggle button */
  expandable?: boolean;
  /** Controlled expanded state */
  expanded?: boolean;
  /** Initial expanded state for uncontrolled mode */
  defaultExpanded?: boolean;
  /** Callback fired when expanded state changes */
  onExpandChange?: (expanded: boolean) => void;
  /** Callback fired when text truncation state changes */
  onTruncateChange?: (isTruncated: boolean) => void;
  /** Custom label for the expand button (default: "Show more") */
  expandText?: React.ReactNode;
  /** Custom label for the collapse button (default: "Show less") */
  collapseText?: React.ReactNode;
  /** Custom toggle renderer */
  renderToggle?: (props: EllipsisToggleRenderProps) => React.ReactNode;
  /** Show toggle button even when text is not overflowing */
  alwaysShowToggle?: boolean;
  /** Show native browser title tooltip when truncated (or a custom string) */
  tooltip?: boolean | string;
  /** Optional className for the default toggle button */
  toggleClassName?: string;
  /** Optional inline styles for the default toggle button */
  toggleStyle?: React.CSSProperties;
  /**
   * LLM streaming-safe mode (default: false).
   * Coalesces overflow checks via `requestAnimationFrame`, uses zero-jitter CSS line-clamp during
   * active streaming, and triggers a fresh final measurement when transitioning `true` -> `false`.
   */
  streaming?: boolean;
  /** Optional native title attribute */
  title?: string;
  /** HTML tag to render (default: "div") */
  as?: T;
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
    const [measuredTruncated, setMeasuredTruncated] = useState(false);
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
      warnRichChildren();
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

    const hookTruncation = useTruncation(innerRef, {
      maxLines: normalizedMaxLines,
      streaming,
      disabled: !shouldMeasure || isExpanded || usesMeasuredTruncation || !hasContent,
      contentKey: children
    });

    const isTruncated = hasContent
      ? usesMeasuredTruncation
        ? measuredTruncated
        : hookTruncation.isTruncated
      : false;
    const effectiveHasMeasured = hasContent
      ? usesMeasuredTruncation
        ? hasMeasuredSize
        : hookTruncation.hasMeasured
      : true;

    // Notify truncation changes from an effect (never from inside a state updater, which React
    // may invoke twice in StrictMode / concurrent rendering).
    useTruncateReporter(isTruncated, onTruncateChange);

    useIsomorphicLayoutEffect(() => {
      if (!shouldMeasure || isExpanded) {
        return;
      }

      if (!usesMeasuredTruncation) {
        setTruncatedText(null);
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
        // getBoundingClientRect() is subpixel-precise but includes CSS transforms (e.g. a dialog
        // opening with `scale(.9)`), and ResizeObserver never fires when a transform changes.
        // Trust it only while it agrees with the untransformed, integer-rounded offsetWidth.
        const rect = getRect(el)?.width ?? 0;
        const offsetW = el.offsetWidth;
        const rectWidth = offsetW > 0 && Math.abs(rect - offsetW) > 1 ? offsetW : rect;
        const rawContentWidth =
          rectWidth > 0 ? rectWidth - padX - borderX : el.clientWidth - padX;
        const contentWidth = Math.max(0, rawContentWidth || el.clientWidth);

        const probe = doc.createElement('div');
        probe.setAttribute('aria-hidden', 'true');
        probe.style.cssText =
          'display:block;position:absolute;visibility:hidden;pointer-events:none;z-index:-1;' +
          'top:-9999px;left:-9999px;box-sizing:border-box;padding:0;border:0;margin:0;' +
          'min-width:0;max-width:none;height:auto;max-height:none;overflow:visible;transform:none;' +
          `width:${contentWidth > 0 ? `${contentWidth}px` : 'auto'}`;
        for (const prop of PROBE_TEXT_PROPERTIES) {
          const value =
            typeof computed.getPropertyValue === 'function' ? computed.getPropertyValue(prop) : '';
          if (value) {
            probe.style.setProperty(prop, value);
          }
        }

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
          const probeLineH = getRect(probe)?.height || probe.offsetHeight;
          const parsedLineH = parseFloat(computed.lineHeight);
          const singleLineH =
            probeLineH > 0
              ? probeLineH
              : Number.isFinite(parsedLineH) && parsedLineH > 0
                ? parsedLineH
                : 0;

          let toggleProbeNode: HTMLElement | null = null;
          let spaceNode: Text | null = null;
          if (effectiveInlineToggle && expandable) {
            spaceNode = doc.createTextNode(' ');
            if (toggleMeasureRef.current) {
              toggleProbeNode = toggleMeasureRef.current.cloneNode(true) as HTMLElement;
              toggleProbeNode.removeAttribute('id');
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
          const maxAllowedHeight =
            singleLineH > 0
              ? singleLineH * (normalizedMaxLines - 1) + lineWithToggleH + 1
              : el.clientHeight > 0
                ? el.clientHeight + 1
                : Number.POSITIVE_INFINITY;

          const checkWidth = contentWidth > 0;
          const doesOverflow = () =>
            probe.scrollHeight > maxAllowedHeight ||
            (checkWidth && probe.scrollWidth > contentWidth + 1);

          textNode.data = plainText;
          const overflowsSelf = doesOverflow();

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
      hasContent
    ]);

    const Tag = as as React.ElementType;

    const clampStyle = useMemo<React.CSSProperties | undefined>(() => {
      if (isExpanded) {
        return style;
      }
      if (usesMeasuredTruncation) {
        return hasMeasuredSize ? { overflow: 'hidden', ...style } : style;
      }
      return {
        display: '-webkit-box',
        WebkitLineClamp: normalizedMaxLines,
        lineClamp: normalizedMaxLines,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        ...style
      };
    }, [isExpanded, usesMeasuredTruncation, hasMeasuredSize, normalizedMaxLines, style]);

    const resolvedTitle =
      title ??
      (typeof tooltip === 'string'
        ? tooltip
        : tooltip === true && !isExpanded && isTruncated && plainText
          ? plainText
          : undefined);

    const contentId = id ?? (expandable && !effectiveInlineToggle ? autoId : undefined);
    const showToggle =
      expandable &&
      (alwaysShowToggle || (hasContent && (isExpanded || !effectiveHasMeasured || isTruncated)));

    const toggleElement = showToggle
      ? renderToggle
        ? effectiveInlineToggle
          ? (
            <span
              ref={setToggleMeasureRef}
              style={{ display: 'inline', whiteSpace: 'nowrap' }}
            >
              {renderToggle({ expanded: isExpanded, toggle, isTruncated })}
            </span>
          )
          : renderToggle({ expanded: isExpanded, toggle, isTruncated })
        : (
          <button
            ref={setToggleMeasureRef}
            type="button"
            onClick={toggle}
            aria-expanded={isExpanded}
            aria-controls={effectiveInlineToggle ? undefined : contentId}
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
        <span aria-hidden="true">{truncatedText}</span>
        <span data-ellipsis-full-text="" style={VISUALLY_HIDDEN_STYLE}>
          {plainText}
        </span>
      </>
    ) : (
      children
    );

    const content = (
      <Tag ref={setRefs} id={contentId} style={clampStyle} title={resolvedTitle} {...rest}>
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

export const Ellipsis = EllipsisImpl as unknown as EllipsisComponent;
