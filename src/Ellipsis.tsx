import * as React from 'react';
import {
  useMemo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  forwardRef
} from 'react';

// Intrinsic tag names, derived without the `React.JSX` namespace so the published types also work
// with older `@types/react` releases (and with @types/react 19, which dropped the global JSX).
type IntrinsicEl = Extract<React.ElementType, string>;

// Measure before paint on the client (no flash of untruncated text); plain effect during SSR.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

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
const PROBE_TEXT_PROPERTIES = [
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'font-stretch',
  'font-kerning',
  'font-feature-settings',
  'font-variation-settings',
  'font-optical-sizing',
  'font-size-adjust',
  'letter-spacing',
  'word-spacing',
  'line-height',
  'text-transform',
  'text-indent',
  'text-rendering',
  'tab-size',
  'word-break',
  'overflow-wrap',
  'line-break',
  'hyphens',
  'white-space',
  'direction',
  'unicode-bidi',
  'writing-mode',
  'text-orientation'
] as const;

const warnedKeys = new Set<string>();
function devWarn(key: string, message: string): void {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if ((env && env.NODE_ENV === 'production') || warnedKeys.has(key)) {
    return;
  }
  warnedKeys.add(key);
  if (typeof console !== 'undefined') {
    console.warn(`[react-text-ellipsis-clamp] ${message}`);
  }
}

function isPlainTextChildren(children: React.ReactNode): boolean {
  return React.Children.toArray(children).every(
    (child) => typeof child === 'string' || typeof child === 'number'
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
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return '';
}

function clampMiddleRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.55;
  return Math.min(0.9, Math.max(0.1, ratio));
}

type GraphemeSegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity?: 'grapheme' | 'word' | 'sentence' }
) => {
  segment(input: string): Iterable<{ segment: string }>;
};

function splitGraphemes(text: string): string[] {
  const SegmenterCtor = (Intl as { Segmenter?: GraphemeSegmenterCtor }).Segmenter;
  if (typeof SegmenterCtor === 'function') {
    const segmenter = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    const units: string[] = [];
    for (const part of segmenter.segment(text)) {
      units.push(part.segment);
    }
    return units;
  }
  return Array.from(text);
}

function isWhitespaceGrapheme(unit: string): boolean {
  return /^\s+$/.test(unit);
}

function snapEndToWordBoundary(graphemes: string[], end: number): number {
  if (end >= graphemes.length || end <= 0) {
    return end;
  }
  if (isWhitespaceGrapheme(graphemes[end])) {
    return end;
  }
  // The prefix [0, i) is non-empty after trimEnd() iff it contains a non-whitespace grapheme.
  let firstNonWhitespace = -1;
  for (let i = 0; i < end; i++) {
    if (!isWhitespaceGrapheme(graphemes[i])) {
      firstNonWhitespace = i;
      break;
    }
  }
  if (firstNonWhitespace === -1) {
    return end;
  }
  for (let i = end - 1; i > firstNonWhitespace; i--) {
    if (isWhitespaceGrapheme(graphemes[i])) {
      return i;
    }
  }
  return end;
}

function snapStartToWordBoundary(graphemes: string[], start: number): number {
  if (start <= 0 || start >= graphemes.length) {
    return start;
  }
  if (isWhitespaceGrapheme(graphemes[start - 1]) || isWhitespaceGrapheme(graphemes[start])) {
    return start;
  }
  // The suffix (i, len) is non-empty after trimStart() iff it contains a non-whitespace grapheme.
  let lastNonWhitespace = -1;
  for (let i = graphemes.length - 1; i > start; i--) {
    if (!isWhitespaceGrapheme(graphemes[i])) {
      lastNonWhitespace = i;
      break;
    }
  }
  for (let i = start; i < lastNonWhitespace; i++) {
    if (isWhitespaceGrapheme(graphemes[i])) {
      return i + 1;
    }
  }
  return start;
}

function formatMiddleText(
  graphemes: string[],
  originalText: string,
  totalUnits: number,
  ratio: number,
  ellipsisText: string,
  wordBoundary: boolean
): string {
  if (totalUnits >= graphemes.length) {
    return originalText;
  }
  if (totalUnits <= 0) {
    return ellipsisText;
  }
  const prefixLen = Math.round(totalUnits * ratio);
  const suffixLen = totalUnits - prefixLen;
  const prefixEnd = wordBoundary && prefixLen > 0 ? snapEndToWordBoundary(graphemes, prefixLen) : prefixLen;
  const rawSuffixStart = graphemes.length - suffixLen;
  const suffixStart =
    wordBoundary && suffixLen > 0 ? snapStartToWordBoundary(graphemes, rawSuffixStart) : rawSuffixStart;
  const prefix = prefixLen > 0 ? graphemes.slice(0, prefixEnd).join('').trimEnd() : '';
  const suffix = suffixLen > 0 ? graphemes.slice(suffixStart).join('').trimStart() : '';
  return `${prefix}${ellipsisText}${suffix}`;
}

function formatEndText(
  graphemes: string[],
  originalText: string,
  totalUnits: number,
  ellipsisText: string,
  wordBoundary: boolean
): string {
  if (totalUnits >= graphemes.length) {
    return originalText;
  }
  if (totalUnits <= 0) {
    return ellipsisText;
  }
  const end = wordBoundary ? snapEndToWordBoundary(graphemes, totalUnits) : totalUnits;
  return `${graphemes.slice(0, end).join('').trimEnd()}${ellipsisText}`;
}

function formatStartText(
  graphemes: string[],
  originalText: string,
  totalUnits: number,
  ellipsisText: string,
  wordBoundary: boolean
): string {
  if (totalUnits >= graphemes.length) {
    return originalText;
  }
  if (totalUnits <= 0) {
    return ellipsisText;
  }
  const rawStart = graphemes.length - totalUnits;
  const start = wordBoundary ? snapStartToWordBoundary(graphemes, rawStart) : rawStart;
  return `${ellipsisText}${graphemes.slice(start).join('').trimStart()}`;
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
      as = 'div',
      style,
      title,
      children,
      ...rest
    },
    forwardedRef
  ) => {
    const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
    const [isTruncated, setIsTruncated] = useState(false);
    const [hasMeasuredSize, setHasMeasuredSize] = useState(false);
    const [truncatedText, setTruncatedText] = useState<string | null>(null);

    const innerRef = useRef<HTMLElement | null>(null);
    const toggleMeasureRef = useRef<HTMLElement | null>(null);
    const onTruncateChangeRef = useRef(onTruncateChange);
    onTruncateChangeRef.current = onTruncateChange;

    const isControlled = controlledExpanded !== undefined;
    const isExpanded = isControlled ? controlledExpanded : uncontrolledExpanded;
    const normalizedMaxLines = Number.isFinite(maxLines) ? Math.max(1, Math.floor(maxLines)) : 2;
    const clampedRatio = clampMiddleRatio(middleRatio);

    // JS (binary-search) truncation renders a plain string, which would flatten any markup in
    // `children`. Only use it for plain string/number children; otherwise fall back to the CSS
    // end clamp (and a sibling toggle) so links, <strong>, etc. are preserved.
    const plainTextChildren = useMemo(() => isPlainTextChildren(children), [children]);
    const wantsMeasuredTruncation =
      mode === 'middle' ||
      mode === 'start' ||
      (inlineToggle && expandable) ||
      (wordBoundary && mode === 'end');
    const usesMeasuredTruncation = wantsMeasuredTruncation && plainTextChildren;
    const effectiveInlineToggle = inlineToggle && usesMeasuredTruncation;

    if (wantsMeasuredTruncation && !plainTextChildren) {
      devWarn(
        'rich-children',
        'mode="middle" / mode="start", wordBoundary and inlineToggle need plain string children. ' +
          'Children containing elements fall back to the CSS end clamp (toggle rendered below).'
      );
    }

    const hasContent = useMemo(
      () => React.Children.toArray(children).some((child) => child !== ''),
      [children]
    );
    const plainText = useMemo(() => extractTextContent(children), [children]);
    const graphemes = useMemo(() => splitGraphemes(plainText), [plainText]);
    const expandLabelText = useMemo(
      () => extractTextContent(expandText) || 'Show more',
      [expandText]
    );

    const setRefs = useCallback(
      (node: HTMLElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          (forwardedRef as React.MutableRefObject<HTMLElement | null>).current = node;
        }
      },
      [forwardedRef]
    );

    const toggle = useCallback(() => {
      const next = !isExpanded;
      if (!isControlled) {
        setUncontrolledExpanded(next);
      }
      onExpandChange?.(next);
    }, [isExpanded, isControlled, onExpandChange]);

    const updateTruncatedState = useCallback((next: boolean) => {
      setIsTruncated(next);
    }, []);

    // Notify truncation changes from an effect (never from inside a state updater, which React
    // may invoke twice in StrictMode / concurrent rendering).
    const lastReportedTruncatedRef = useRef(false);
    useEffect(() => {
      if (lastReportedTruncatedRef.current !== isTruncated) {
        lastReportedTruncatedRef.current = isTruncated;
        onTruncateChangeRef.current?.(isTruncated);
      }
    }, [isTruncated]);

    // Stable keys so inline objects (toggleStyle) don't trigger a full re-measure every render.
    const toggleStyleRef = useRef(toggleStyle);
    toggleStyleRef.current = toggleStyle;
    const toggleStyleKey = useMemo(() => {
      try {
        return JSON.stringify(toggleStyle ?? null);
      } catch {
        return String(Math.random());
      }
    }, [toggleStyle]);

    const shouldMeasure =
      usesMeasuredTruncation || expandable || onTruncateChange !== undefined || tooltip === true;

    useIsomorphicLayoutEffect(() => {
      if (!shouldMeasure || isExpanded) {
        return;
      }

      if (!hasContent) {
        setHasMeasuredSize(true);
        setTruncatedText(null);
        updateTruncatedState(false);
        return;
      }

      const el = innerRef.current;
      if (!el) {
        return;
      }

      const measure = () => {
        if (
          el.clientHeight === 0 &&
          el.scrollHeight === 0 &&
          el.clientWidth === 0 &&
          el.scrollWidth === 0
        ) {
          setHasMeasuredSize(false);
          return;
        }

        if (!usesMeasuredTruncation) {
          setHasMeasuredSize(true);
          setTruncatedText(null);
          const truncated =
            el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
          updateTruncatedState(truncated);
          return;
        }

        if (!plainText) {
          setHasMeasuredSize(true);
          setTruncatedText(null);
          updateTruncatedState(false);
          return;
        }

        const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
        if (!doc) {
          return;
        }

        const ownerWin = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
        const computed =
          ownerWin && typeof ownerWin.getComputedStyle === 'function'
            ? ownerWin.getComputedStyle(el)
            : el.style;

        const padX =
          (parseFloat(computed.paddingLeft) || 0) + (parseFloat(computed.paddingRight) || 0);
        const borderX =
          (parseFloat(computed.borderLeftWidth) || 0) +
          (parseFloat(computed.borderRightWidth) || 0);
        const rectWidth =
          typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect().width : 0;
        const rawContentWidth =
          rectWidth > 0 ? rectWidth - padX - borderX : el.clientWidth - padX;
        const contentWidth = Math.max(0, rawContentWidth || el.clientWidth);

        const probe = doc.createElement('div');
        probe.setAttribute('aria-hidden', 'true');
        probe.style.display = 'block';
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.pointerEvents = 'none';
        probe.style.zIndex = '-1';
        probe.style.top = '-9999px';
        probe.style.left = '-9999px';
        probe.style.boxSizing = 'border-box';
        probe.style.padding = '0';
        probe.style.border = '0';
        probe.style.margin = '0';
        probe.style.minWidth = '0';
        probe.style.maxWidth = 'none';
        probe.style.height = 'auto';
        probe.style.maxHeight = 'none';
        probe.style.overflow = 'visible';
        probe.style.transform = 'none';
        probe.style.width = contentWidth > 0 ? `${contentWidth}px` : 'auto';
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
          const rectH =
            typeof probe.getBoundingClientRect === 'function'
              ? probe.getBoundingClientRect().height
              : 0;
          const probeLineH = rectH > 0 ? rectH : probe.offsetHeight;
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
            } else {
              const btn = doc.createElement('button');
              btn.type = 'button';
              btn.textContent = expandLabelText;
              if (toggleClassName) btn.className = toggleClassName;
              btn.style.background = 'none';
              btn.style.border = 'none';
              btn.style.padding = '0';
              btn.style.margin = '0';
              btn.style.font = 'inherit';
              btn.style.display = 'inline';
              btn.style.whiteSpace = 'nowrap';
              if (toggleStyleRef.current) {
                Object.assign(btn.style, toggleStyleRef.current);
              }
              toggleProbeNode = btn;
            }
          }

          let lineWithToggleH = singleLineH;
          if (singleLineH > 0 && toggleProbeNode && spaceNode) {
            probe.appendChild(spaceNode);
            probe.appendChild(toggleProbeNode);
            const withToggleRectH =
              typeof probe.getBoundingClientRect === 'function'
                ? probe.getBoundingClientRect().height
                : 0;
            lineWithToggleH = Math.max(
              singleLineH,
              withToggleRectH > 0 ? withToggleRectH : probe.offsetHeight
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
          const doesOverflow = () => {
            const hOverflow = probe.scrollHeight > maxAllowedHeight;
            const wOverflow = checkWidth && probe.scrollWidth > contentWidth + 1;
            return hOverflow || wOverflow;
          };

          textNode.data = plainText;
          const overflowsSelf = doesOverflow();

          if (!overflowsSelf && !(effectiveInlineToggle && expandable && alwaysShowToggle)) {
            setHasMeasuredSize(true);
            setTruncatedText(null);
            updateTruncatedState(false);
            return;
          }

          if (toggleProbeNode && spaceNode) {
            probe.appendChild(spaceNode);
            probe.appendChild(toggleProbeNode);
            if (!overflowsSelf && !doesOverflow()) {
              setHasMeasuredSize(true);
              setTruncatedText(null);
              updateTruncatedState(false);
              return;
            }
          }

          let lo = 0;
          let hi = graphemes.length;
          let best = 0;

          const formatCandidate = (count: number): string => {
            if (mode === 'middle') {
              return formatMiddleText(
                graphemes,
                plainText,
                count,
                clampedRatio,
                ellipsisText,
                wordBoundary
              );
            }
            if (mode === 'start') {
              return formatStartText(graphemes, plainText, count, ellipsisText, wordBoundary);
            }
            return formatEndText(graphemes, plainText, count, ellipsisText, wordBoundary);
          };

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

          setHasMeasuredSize(true);
          setTruncatedText(finalString);
          updateTruncatedState(overflowsSelf || finalString !== plainText);
        } finally {
          mountTarget.removeChild(probe);
        }
      };

      measure();

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
      }

      const fallbackWindow =
        el.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : null);
      if (fallbackWindow) {
        fallbackWindow.addEventListener('resize', measure);
        return () => fallbackWindow.removeEventListener('resize', measure);
      }
    }, [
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
      updateTruncatedState
    ]);

    const Tag = as as React.ElementType;

    const clampStyle = useMemo<React.CSSProperties>(() => {
      if (isExpanded) {
        return style || {};
      }
      if (usesMeasuredTruncation) {
        if (hasMeasuredSize) {
          return {
            overflow: 'hidden',
            ...(style || {})
          };
        }
        return style || {};
      }
      return {
        display: '-webkit-box',
        WebkitLineClamp: normalizedMaxLines,
        lineClamp: normalizedMaxLines,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        ...(style || {})
      };
    }, [isExpanded, usesMeasuredTruncation, hasMeasuredSize, normalizedMaxLines, style]);

    const resolvedTitle =
      title ??
      (typeof tooltip === 'string'
        ? tooltip
        : tooltip === true && !isExpanded && isTruncated && plainText
          ? plainText
          : undefined);

    const showToggle =
      expandable &&
      (alwaysShowToggle || (hasContent && (isExpanded || !hasMeasuredSize || isTruncated)));

    const toggleElement = showToggle
      ? renderToggle
        ? effectiveInlineToggle
          ? (
            <span
              ref={(node) => {
                toggleMeasureRef.current = node;
              }}
              style={{ display: 'inline', whiteSpace: 'nowrap' }}
            >
              {renderToggle({ expanded: isExpanded, toggle, isTruncated })}
            </span>
          )
          : renderToggle({ expanded: isExpanded, toggle, isTruncated })
        : (
          <button
            ref={(node) => {
              toggleMeasureRef.current = node;
            }}
            type="button"
            onClick={toggle}
            aria-expanded={isExpanded}
            className={toggleClassName}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              margin: effectiveInlineToggle ? 0 : '.25rem 0 0 0',
              display: effectiveInlineToggle ? 'inline' : undefined,
              whiteSpace: effectiveInlineToggle ? 'nowrap' : undefined,
              cursor: 'pointer',
              textDecoration: 'underline',
              font: 'inherit',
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

    if (!expandable) {
      return (
        <Tag ref={setRefs} style={clampStyle} title={resolvedTitle} {...rest}>
          {renderedBody}
        </Tag>
      );
    }

    if (effectiveInlineToggle) {
      return (
        <Tag ref={setRefs} style={clampStyle} title={resolvedTitle} {...rest}>
          {renderedBody}
          {toggleElement ? ' ' : null}
          {toggleElement}
        </Tag>
      );
    }

    return (
      <>
        <Tag ref={setRefs} style={clampStyle} title={resolvedTitle} {...rest}>
          {renderedBody}
        </Tag>
        {toggleElement}
      </>
    );
  }
);

EllipsisImpl.displayName = 'Ellipsis';

export const Ellipsis = EllipsisImpl as unknown as EllipsisComponent;
