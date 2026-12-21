import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** @internal Measure before paint on the client (no flash); plain effect during SSR. */
export const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** @internal Resolve the owning window (iframe / portal safe). */
export const getOwnerWindow = (el: HTMLElement): Window | null =>
  el.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : null);

/** @internal True when all box dimensions are zero (detached or display:none). */
export const isZeroBox = (el: HTMLElement): boolean =>
  !el.clientHeight && !el.scrollHeight && !el.clientWidth && !el.scrollWidth;

/** @internal True when content overflows its client box beyond a 1px subpixel tolerance. */
export const isOverflowing = (el: HTMLElement): boolean =>
  el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;

/**
 * @internal Observe element resizes (window `resize` fallback when `ResizeObserver` is absent) and
 * web-font loads: a font swap changes text metrics without necessarily resizing a clamped box, so
 * `ResizeObserver` alone would leave a stale measurement.
 */
export function observeResize(el: HTMLElement, onResize: () => void): () => void {
  const fonts = (el.ownerDocument as { fonts?: EventTarget } | null)?.fonts;
  const onFonts = () => onResize();
  fonts?.addEventListener?.('loadingdone', onFonts);
  let stop: (() => void) | undefined;
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => onResize());
    observer.observe(el);
    stop = () => observer.disconnect();
  } else {
    const win = getOwnerWindow(el);
    win?.addEventListener('resize', onResize);
    stop = () => win?.removeEventListener('resize', onResize);
  }
  return () => {
    stop();
    fonts?.removeEventListener?.('loadingdone', onFonts);
  };
}

/** @internal Fire onTruncateChange once per state transition (StrictMode-safe). */
export function useTruncateReporter(
  isTruncated: boolean,
  onTruncateChange?: (isTruncated: boolean) => void
): void {
  const cbRef = useRef(onTruncateChange);
  cbRef.current = onTruncateChange;
  const lastRef = useRef(false);
  useEffect(() => {
    if (lastRef.current !== isTruncated) {
      lastRef.current = isTruncated;
      cbRef.current?.(isTruncated);
    }
  }, [isTruncated]);
}

function getRafHost(win: Window | null): {
  requestAnimationFrame?: Window['requestAnimationFrame'];
  cancelAnimationFrame?: Window['cancelAnimationFrame'];
} {
  return typeof win?.requestAnimationFrame === 'function' ? win : globalThis;
}

export type UseTruncationOptions = {
  /** Line-clamp value whose changes trigger a fresh measurement. */
  maxLines?: number;
  /**
   * LLM streaming-safe mode (default: false).
   * Coalesces layout measurements via `requestAnimationFrame` while active, cancels pending frames
   * on unmount or exit, and runs an immediate final measurement when transitioning `true` -> `false`.
   */
  streaming?: boolean;
  /** Disable measurement and resize observation (default: false). */
  disabled?: boolean;
  /** Optional dependency value (e.g. text string or children) whose changes trigger re-measurement. */
  contentKey?: unknown;
  /** Callback fired once per truncation state change (StrictMode-safe). */
  onTruncateChange?: (isTruncated: boolean) => void;
};

export type UseTruncationResult = {
  /** Whether the observed element is currently overflowing its bounds. */
  isTruncated: boolean;
  /** Whether at least one non-zero layout measurement has completed. */
  hasMeasured: boolean;
  /** Manually trigger a fresh overflow measurement. */
  measure: () => void;
};

/**
 * Headless hook that detects element overflow using `ResizeObserver` (with window `resize`
 * fallback) and optional `requestAnimationFrame` coalescing for LLM streaming updates.
 */
export function useTruncation<T extends HTMLElement = HTMLElement>(
  ref: { readonly current: T | null },
  options: UseTruncationOptions = {}
): UseTruncationResult {
  const { maxLines, streaming = false, disabled = false, contentKey, onTruncateChange } = options;

  const [isTruncated, setIsTruncated] = useState(false);
  const [hasMeasured, setHasMeasured] = useState(false);

  useTruncateReporter(isTruncated, onTruncateChange);

  const rafRef = useRef<{ id: number; win: Window | null } | null>(null);
  const wasStreamingRef = useRef(false);
  const observedRef = useRef<{
    el: T;
    cb: () => void;
    cleanup: (() => void) | undefined;
  } | null>(null);

  const cancelPendingRaf = useCallback(() => {
    const pending = rafRef.current;
    if (!pending) return;
    rafRef.current = null;
    const host = getRafHost(pending.win);
    if (typeof host.cancelAnimationFrame === 'function') host.cancelAnimationFrame(pending.id);
  }, []);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (isZeroBox(el)) {
      setHasMeasured(false);
      return;
    }
    setHasMeasured(true);
    setIsTruncated(isOverflowing(el));
  }, [ref]);

  const scheduleMeasure = useCallback(() => {
    const el = ref.current;
    if (!el || rafRef.current) return;
    const win = getOwnerWindow(el);
    const host = getRafHost(win);
    if (typeof host.requestAnimationFrame !== 'function') {
      measure();
      return;
    }
    const token = { win, id: 0 };
    rafRef.current = token;
    token.id = host.requestAnimationFrame(() => {
      if (rafRef.current !== token) return;
      rafRef.current = null;
      measure();
    });
  }, [ref, measure]);

  useIsomorphicLayoutEffect(
    () => () => {
      cancelPendingRaf();
      observedRef.current?.cleanup?.();
      observedRef.current = null;
    },
    [cancelPendingRaf]
  );

  // While streaming=true, keep any in-flight rAF alive so rapid token chunks coalesce to at most
  // one layout read per animation frame instead of starving measurement.
  useIsomorphicLayoutEffect(() => {
    if (disabled) {
      cancelPendingRaf();
      wasStreamingRef.current = streaming;
      return;
    }
    if (streaming) {
      wasStreamingRef.current = true;
      scheduleMeasure();
      return;
    }
    const exitedStreaming = wasStreamingRef.current;
    wasStreamingRef.current = false;
    if (exitedStreaming) cancelPendingRaf();
    measure();
  }, [disabled, streaming, maxLines, contentKey, measure, scheduleMeasure, cancelPendingRaf]);

  // Rebind ResizeObserver only when the target element, disabled state, or callback changes.
  useIsomorphicLayoutEffect(() => {
    const el = disabled ? null : ref.current;
    const cb = streaming ? scheduleMeasure : measure;
    const prev = observedRef.current;
    if (prev && prev.el === el && prev.cb === cb) return;
    prev?.cleanup?.();
    observedRef.current = el ? { el, cb, cleanup: observeResize(el, cb) } : null;
  });

  return { isTruncated, hasMeasured, measure };
}
