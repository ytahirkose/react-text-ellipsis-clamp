import React, { useMemo, useState, useEffect, useRef, useCallback, forwardRef } from 'react';

type IntrinsicEl = keyof React.JSX.IntrinsicElements;

export type EllipsisToggleRenderProps = {
  expanded: boolean;
  toggle: () => void;
  isTruncated: boolean;
};

export type EllipsisProps<T extends IntrinsicEl = 'div'> = {
  /** Number of lines to display before truncating (default: 2) */
  maxLines?: number;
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

const EllipsisImpl = forwardRef<HTMLElement, EllipsisProps<IntrinsicEl>>(
  (
    {
      maxLines = 2,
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

    const innerRef = useRef<HTMLElement | null>(null);
    const onTruncateChangeRef = useRef(onTruncateChange);
    onTruncateChangeRef.current = onTruncateChange;

    const isControlled = controlledExpanded !== undefined;
    const isExpanded = isControlled ? controlledExpanded : uncontrolledExpanded;
    const normalizedMaxLines = Number.isFinite(maxLines) ? Math.max(1, Math.floor(maxLines)) : 2;
    const hasContent = useMemo(
      () => React.Children.toArray(children).some((child) => child !== ''),
      [children]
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

    const shouldMeasure = expandable || onTruncateChange !== undefined || tooltip === true;

    useEffect(() => {
      if (!shouldMeasure || isExpanded) {
        return;
      }

      if (!hasContent) {
        setHasMeasuredSize(true);
        setIsTruncated((prev) => {
          if (prev) {
            onTruncateChangeRef.current?.(false);
          }
          return false;
        });
        return;
      }

      const el = innerRef.current;
      if (!el) {
        return;
      }

      const measure = () => {
        if (el.clientHeight === 0 && el.scrollHeight === 0) {
          setHasMeasuredSize(false);
          return;
        }
        setHasMeasuredSize(true);
        const truncated =
          el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
        setIsTruncated((prev) => {
          if (prev !== truncated) {
            onTruncateChangeRef.current?.(truncated);
          }
          return truncated;
        });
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
    }, [shouldMeasure, isExpanded, normalizedMaxLines, children, hasContent]);

    const Tag = as as React.ElementType;

    const clampStyle = useMemo<React.CSSProperties>(() => {
      if (isExpanded) {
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
    }, [isExpanded, normalizedMaxLines, style]);

    const tooltipText = useMemo(
      () => (tooltip === true ? extractTextContent(children) : ''),
      [tooltip, children]
    );

    const resolvedTitle =
      title ??
      (typeof tooltip === 'string'
        ? tooltip
        : tooltip === true && !isExpanded && isTruncated && tooltipText
          ? tooltipText
          : undefined);

    const textElement = (
      <Tag ref={setRefs} style={clampStyle} title={resolvedTitle} {...rest}>
        {children}
      </Tag>
    );

    if (!expandable) {
      return textElement;
    }

    const showToggle = alwaysShowToggle || (hasContent && (isExpanded || !hasMeasuredSize || isTruncated));

    const toggleElement = showToggle
      ? renderToggle
        ? renderToggle({ expanded: isExpanded, toggle, isTruncated })
        : (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={isExpanded}
            className={toggleClassName}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              margin: '.25rem 0 0 0',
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

    return (
      <>
        {textElement}
        {toggleElement}
      </>
    );
  }
);

EllipsisImpl.displayName = 'Ellipsis';

export const Ellipsis = EllipsisImpl as unknown as EllipsisComponent;
