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

/**
 * @internal True when content overflows its client box beyond a 1px subpixel tolerance. With a tight
 * line height (`line-height: 1` on a heading) glyph boxes stick out of the last line and count
 * towards `scrollHeight` although every line is visible, so that overhang is not overflow.
 */
export function isOverflowing(el: HTMLElement): boolean {
  if (el.scrollWidth > el.clientWidth + 1) return true;
  const excess = el.scrollHeight - el.clientHeight;
  if (excess <= 1) return false;
  const lineHeight = parseFloat(getOwnerWindow(el)?.getComputedStyle?.(el).lineHeight ?? '');
  // `normal` never overhangs; an overhang of half a line or more is not plausible.
  if (!(excess < lineHeight / 2)) return true;
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  const scale = el.getBoundingClientRect().height / el.offsetHeight || 1;
  const glyphHeight = (range.getClientRects?.()[0]?.height ?? 0) / scale;
  return excess > (glyphHeight - lineHeight) / 2 + 1;
}

function getRafHost(win: Window | null): {
  requestAnimationFrame?: Window['requestAnimationFrame'];
  cancelAnimationFrame?: Window['cancelAnimationFrame'];
} {
  return typeof win?.requestAnimationFrame === 'function' ? win : globalThis;
}

/**
 * @internal Observe element resizes (window `resize` fallback when `ResizeObserver` is absent) and
 * web-font loads: a font swap changes text metrics without necessarily resizing a clamped box, so
 * `ResizeObserver` alone would leave a stale measurement. Font events are coalesced to one
 * `requestAnimationFrame` (every mounted instance listens, and fonts often load in bursts).
 */
export function observeResize(el: HTMLElement, onResize: () => void): () => void {
  const fonts = (
    el.ownerDocument as {
      fonts?: EventTarget & { status?: string; ready?: PromiseLike<unknown> };
    } | null
  )?.fonts;
  const win = getOwnerWindow(el);
  const host = getRafHost(win);
  let frame = 0;
  let stopped = false;
  const onFonts = () => {
    if (frame || stopped) return;
    if (typeof host.requestAnimationFrame !== 'function') {
      onResize();
      return;
    }
    frame = host.requestAnimationFrame(() => {
      frame = 0;
      onResize();
    });
  };
  // WebKit does not reliably fire `loadingdone`, but `ready` resolves when the current batch is done.
  const onFontsLoading = () => {
    fonts?.ready?.then(onFonts);
  };
  fonts?.addEventListener?.('loadingdone', onFonts);
  fonts?.addEventListener?.('loading', onFontsLoading);
  if (fonts?.status === 'loading') onFontsLoading();
  let stop: (() => void) | undefined;
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => onResize());
    observer.observe(el);
    stop = () => observer.disconnect();
  } else {
    win?.addEventListener('resize', onResize);
    stop = () => win?.removeEventListener('resize', onResize);
  }
  return () => {
    stopped = true;
    stop();
    fonts?.removeEventListener?.('loadingdone', onFonts);
    fonts?.removeEventListener?.('loading', onFontsLoading);
    if (frame) host.cancelAnimationFrame?.(frame);
    frame = 0;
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

/** Options for {@link useTruncation}. */
export type UseTruncationOptions = {
  /**
   * The line-clamp value you apply to the element. The hook does not style the element; changes
   * to this value only trigger a fresh measurement.
   */
  maxLines?: number;
  /**
   * LLM streaming-safe mode. While active, measurements are coalesced to at most one
   * `requestAnimationFrame`; pending frames are cancelled on unmount or exit, and a synchronous
   * final measurement runs when this flips from `true` to `false`.
   * @default false
   */
  streaming?: boolean;
  /**
   * Stop measuring and observing (the last result is kept).
   * @default false
   */
  disabled?: boolean;
  /** Any value whose change should trigger a re-measure, typically the rendered text. */
  contentKey?: unknown;
  /** Called once per change of `isTruncated` (never for the initial `false`; StrictMode-safe). */
  onTruncateChange?: (isTruncated: boolean) => void;
};

/** Result of {@link useTruncation}. */
export type UseTruncationResult = {
  /**
   * Whether the element's content overflows its box by more than 1px. Clamp with `-webkit-line-clamp`:
   * lines hidden by the unprefixed `line-clamp` cannot be measured.
   */
  isTruncated: boolean;
  /** `false` until a measurement with a non-zero box has run (e.g. while `display: none`). */
  hasMeasured: boolean;
  /** Measure again right now (e.g. after an animation the observers cannot see). */
  measure: () => void;
};

/**
 * Headless overflow detector for elements you clamp yourself (Tailwind `line-clamp-*`,
 * `text-overflow: ellipsis`, `max-height`, …). Re-measures on `ResizeObserver` callbacks (window
 * `resize` fallback), web-font loads, and `contentKey` / `maxLines` changes. SSR-safe.
 *
 * @param ref - Ref to the clamped element (any object with `current`).
 * @example
 * const ref = useRef<HTMLParagraphElement>(null);
 * const { isTruncated } = useTruncation(ref, { contentKey: text });
 * return <p ref={ref} className="line-clamp-2" title={isTruncated ? text : undefined}>{text}</p>;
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
