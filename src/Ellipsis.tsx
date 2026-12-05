import React, { useMemo, useState, useEffect, useRef, useCallback, forwardRef } from 'react';

type IntrinsicEl = keyof React.JSX.IntrinsicElements;

export type EllipsisMode = 'end' | 'middle';

export type EllipsisToggleRenderProps = {
  expanded: boolean;
  toggle: () => void;
  isTruncated: boolean;
};

export type EllipsisProps<T extends IntrinsicEl = 'div'> = {
  /** Number of lines to display before truncating (default: 2) */
  maxLines?: number;
  /** Truncation strategy: CSS end-clamp or binary-searched middle truncation (default: "end") */
  mode?: EllipsisMode;
  /** Ratio of preserved prefix vs suffix when mode="middle" (default: 0.55, clamped 0.1..0.9) */
  middleRatio?: number;
  /** Custom ellipsis string inserted during JS binary-search truncation (default: "...") */
  ellipsisText?: string;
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
} & Omit<React.JSX.IntrinsicElements[T], 'ref' | 'children'>;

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

function formatMiddleText(
  text: string,
  totalChars: number,
  ratio: number,
  ellipsisText: string
): string {
  if (totalChars >= text.length) {
    return text;
  }
  if (totalChars <= 0) {
    return ellipsisText;
  }
  const prefixLen = Math.round(totalChars * ratio);
  const suffixLen = totalChars - prefixLen;
  const prefix = prefixLen > 0 ? text.slice(0, prefixLen).trimEnd() : '';
  const suffix = suffixLen > 0 ? text.slice(text.length - suffixLen).trimStart() : '';
  return `${prefix}${ellipsisText}${suffix}`;
}

function formatEndText(text: string, totalChars: number, ellipsisText: string): string {
  if (totalChars >= text.length) {
    return text;
  }
  if (totalChars <= 0) {
    return ellipsisText;
  }
  return `${text.slice(0, totalChars).trimEnd()}${ellipsisText}`;
}

const EllipsisImpl = forwardRef<HTMLElement, EllipsisProps<IntrinsicEl>>(
  (
    {
      maxLines = 2,
      mode = 'end',
      middleRatio = 0.55,
      ellipsisText = '...',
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
    const usesMeasuredTruncation = mode === 'middle' || inlineToggle;

    const hasContent = useMemo(
      () => React.Children.toArray(children).some((child) => child !== ''),
      [children]
    );
    const plainText = useMemo(() => extractTextContent(children), [children]);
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
      setIsTruncated((prev) => {
        if (prev !== next) {
          onTruncateChangeRef.current?.(next);
        }
        return next;
      });
    }, []);

    const shouldMeasure =
      usesMeasuredTruncation || expandable || onTruncateChange !== undefined || tooltip === true;

    useEffect(() => {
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

        const computed =
          typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
            ? window.getComputedStyle(el)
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
        probe.style.width = contentWidth > 0 ? `${contentWidth}px` : 'auto';
        probe.style.fontFamily = computed.fontFamily;
        probe.style.fontSize = computed.fontSize;
        probe.style.fontWeight = computed.fontWeight;
        probe.style.fontStyle = computed.fontStyle;
        probe.style.letterSpacing = computed.letterSpacing;
        probe.style.lineHeight = computed.lineHeight;
        probe.style.wordBreak = computed.wordBreak;
        probe.style.overflowWrap = computed.overflowWrap;
        probe.style.whiteSpace = computed.whiteSpace;

        const mountTarget = el.parentElement || doc.body;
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
          if (inlineToggle && expandable) {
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
              if (toggleStyle) {
                Object.assign(btn.style, toggleStyle);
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

          if (!overflowsSelf && !(inlineToggle && expandable && alwaysShowToggle)) {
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
          let hi = plainText.length;
          let best = 0;

          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const candidate =
              mode === 'middle'
                ? formatMiddleText(plainText, mid, clampedRatio, ellipsisText)
                : formatEndText(plainText, mid, ellipsisText);
            textNode.data = candidate;
            if (!doesOverflow()) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }

          const finalString =
            best >= plainText.length
              ? plainText
              : mode === 'middle'
                ? formatMiddleText(plainText, best, clampedRatio, ellipsisText)
                : formatEndText(plainText, best, ellipsisText);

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

      if (typeof window !== 'undefined') {
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
      }
    }, [
      shouldMeasure,
      isExpanded,
      usesMeasuredTruncation,
      normalizedMaxLines,
      mode,
      clampedRatio,
      ellipsisText,
      inlineToggle,
      expandable,
      alwaysShowToggle,
      plainText,
      expandLabelText,
      toggleClassName,
      toggleStyle,
      children,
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
        ? inlineToggle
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
              margin: inlineToggle ? 0 : '.25rem 0 0 0',
              display: inlineToggle ? 'inline' : undefined,
              whiteSpace: inlineToggle ? 'nowrap' : undefined,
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

    const renderedBody =
      !isExpanded && usesMeasuredTruncation && truncatedText !== null ? truncatedText : children;

    if (!expandable) {
      return (
        <Tag ref={setRefs} style={clampStyle} title={resolvedTitle} {...rest}>
          {renderedBody}
        </Tag>
      );
    }

    if (inlineToggle) {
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
