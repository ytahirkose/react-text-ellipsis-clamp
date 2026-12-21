import React, { useRef } from 'react';
import { render, renderHook, act, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis, useTruncation, type UseTruncationOptions } from '../src/index';

type Restore = () => void;

function mockHeights(
  getClientHeight: () => number,
  getScrollHeight: () => number,
  onScrollHeightRead?: () => void
): Restore {
  const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
  const originals = keys.map(
    (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
  );
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: getClientHeight
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get: () => {
      onScrollHeightRead?.();
      return getScrollHeight();
    }
  });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 200 });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 200 });
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) {
        Object.defineProperty(HTMLElement.prototype, key, descriptor);
      } else {
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    }
  };
}

function createFakeRaf() {
  let nextId = 1;
  const queue = new Map<number, FrameRequestCallback>();
  const cancelled: number[] = [];
  const origRaf = window.requestAnimationFrame;
  const origCaf = window.cancelAnimationFrame;

  const requestSpy = jest.fn((cb: FrameRequestCallback) => {
    const id = nextId++;
    queue.set(id, cb);
    return id;
  });
  const cancelSpy = jest.fn((id: number) => {
    cancelled.push(id);
    queue.delete(id);
  });

  window.requestAnimationFrame = requestSpy;
  window.cancelAnimationFrame = cancelSpy;

  return {
    requestSpy,
    cancelSpy,
    cancelled,
    pendingCount: () => queue.size,
    flushNext() {
      const first = queue.entries().next();
      if (first.done) return false;
      const [id, cb] = first.value;
      queue.delete(id);
      cb(16);
      return true;
    },
    flushAll() {
      const entries = Array.from(queue.entries());
      queue.clear();
      for (const [, cb] of entries) cb(16);
    },
    restore() {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
    }
  };
}

function createFakeResizeObserver() {
  const origRO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  const instances: Array<{
    callback: () => void;
    observed: Element[];
    disconnected: boolean;
  }> = [];

  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    entry: { callback: () => void; observed: Element[]; disconnected: boolean };
    constructor(cb: () => void) {
      this.entry = { callback: cb, observed: [], disconnected: false };
      instances.push(this.entry);
    }
    observe(el: Element) {
      this.entry.observed.push(el);
    }
    disconnect() {
      this.entry.disconnected = true;
    }
  };

  return {
    instances,
    restore() {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = origRO;
    }
  };
}

// Callback-ref cleanup functions only exist in React 19+ (CI also runs the suite on React 18).
const supportsRefCleanup = Number(React.version.split('.')[0]) >= 19;

describe('useTruncation & streaming mode', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('detects overflow, responds to ResizeObserver, supports manual measure(), and cleans up on unmount', () => {
    const ro = createFakeResizeObserver();
    let scrollH = 80;
    const restoreHeights = mockHeights(
      () => 40,
      () => scrollH
    );
    const onTruncateChange = jest.fn();

    try {
      const Harness = ({ maxLines }: { maxLines: number }) => {
        const ref = useRef<HTMLDivElement>(null);
        const { isTruncated, hasMeasured, measure } = useTruncation(ref, {
          maxLines,
          onTruncateChange
        });
        return (
          <div>
            <div ref={ref} data-testid="box">
              content
            </div>
            <span data-testid="state">{`${isTruncated}:${hasMeasured}`}</span>
            <button type="button" onClick={measure}>
              remeasure
            </button>
          </div>
        );
      };

      const { unmount } = render(<Harness maxLines={2} />);
      expect(screen.getByTestId('state')).toHaveTextContent('true:true');
      expect(onTruncateChange).toHaveBeenCalledTimes(1);
      expect(onTruncateChange).toHaveBeenLastCalledWith(true);
      expect(ro.instances).toHaveLength(1);
      expect(ro.instances[0].observed).toHaveLength(1);

      // Text shrinks -> ResizeObserver triggers update
      scrollH = 32;
      act(() => {
        ro.instances[0].callback();
      });
      expect(screen.getByTestId('state')).toHaveTextContent('false:true');
      expect(onTruncateChange).toHaveBeenLastCalledWith(false);

      // Out-of-band DOM change -> manual measure() picks it up
      scrollH = 120;
      fireEvent.click(screen.getByRole('button', { name: 'remeasure' }));
      expect(screen.getByTestId('state')).toHaveTextContent('true:true');

      unmount();
      expect(ro.instances[0].disconnected).toBe(true);
    } finally {
      ro.restore();
      restoreHeights();
    }
  });

  it('handles zero-size boxes, disabled option, and missing ResizeObserver fallback', () => {
    const origRO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = undefined;

    const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
    const originals = keys.map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    let boxW = 0;
    let boxH = 0;
    let scrollH = 0;
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => boxW });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => boxW });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => boxH });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => scrollH });
    const addSpy = jest.spyOn(window, 'addEventListener');
    const removeSpy = jest.spyOn(window, 'removeEventListener');

    try {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const ref = { current: el };

      const { result, rerender, unmount } = renderHook(
        (props: UseTruncationOptions) => useTruncation(ref, props),
        { initialProps: { maxLines: 2 } as UseTruncationOptions }
      );

      expect(result.current.hasMeasured).toBe(false);
      expect(result.current.isTruncated).toBe(false);
      expect(addSpy).toHaveBeenCalledWith('resize', expect.any(Function));

      // Element becomes visible and overflows
      boxW = 200;
      boxH = 40;
      scrollH = 100;
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(result.current.hasMeasured).toBe(true);
      expect(result.current.isTruncated).toBe(true);

      // Disabling disconnects listener
      rerender({ maxLines: 2, disabled: true });
      expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));

      unmount();
      el.remove();
    } finally {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = origRO;
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    }
  });

  it('coalesces streaming token updates via rAF, cancels on unmount, and runs final measurement on exit', () => {
    const fakeRaf = createFakeRaf();
    const ro = createFakeResizeObserver();
    let scrollHeightReads = 0;
    let scrollH = 40;
    const restoreHeights = mockHeights(
      () => 40,
      () => scrollH,
      () => {
        scrollHeightReads += 1;
      }
    );
    const onTruncateChange = jest.fn();

    try {
      const { rerender, unmount } = render(
        <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
          Token 1
        </Ellipsis>
      );

      // Initial render in streaming mode must NOT read scrollHeight synchronously
      expect(scrollHeightReads).toBe(0);
      expect(fakeRaf.requestSpy).toHaveBeenCalledTimes(1);
      expect(fakeRaf.pendingCount()).toBe(1);

      // Rapid token chunks reuse the same pending animation frame (no starvation, no thrashing)
      rerender(
        <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
          Token 1 Token 2
        </Ellipsis>
      );
      rerender(
        <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
          Token 1 Token 2 Token 3
        </Ellipsis>
      );
      expect(scrollHeightReads).toBe(0);
      expect(fakeRaf.requestSpy).toHaveBeenCalledTimes(1);
      expect(ro.instances).toHaveLength(1); // observer not torn down per token

      // ResizeObserver events during streaming also coalesce into the pending frame
      act(() => {
        ro.instances[0].callback();
      });
      expect(scrollHeightReads).toBe(0);
      expect(fakeRaf.requestSpy).toHaveBeenCalledTimes(1);

      // Next animation frame executes a single measurement
      scrollH = 90;
      act(() => {
        fakeRaf.flushNext();
      });
      expect(scrollHeightReads).toBe(1);
      expect(onTruncateChange).toHaveBeenCalledTimes(1);
      expect(onTruncateChange).toHaveBeenLastCalledWith(true);

      // Queue another frame, then exit streaming=true -> false: pending rAF is cancelled and
      // final measurement executes immediately
      scrollH = 38;
      rerender(
        <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
          Short final
        </Ellipsis>
      );
      expect(fakeRaf.pendingCount()).toBe(1);
      expect(scrollHeightReads).toBe(1);

      rerender(
        <Ellipsis maxLines={2} streaming={false} expandable onTruncateChange={onTruncateChange}>
          Short final
        </Ellipsis>
      );
      expect(fakeRaf.cancelSpy).toHaveBeenCalledTimes(1);
      expect(fakeRaf.pendingCount()).toBe(0);
      expect(scrollHeightReads).toBe(2);
      expect(onTruncateChange).toHaveBeenLastCalledWith(false);

      // Unmount during active streaming cancels pending rAF cleanly
      rerender(
        <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
          Stream again
        </Ellipsis>
      );
      expect(fakeRaf.pendingCount()).toBe(1);
      unmount();
      expect(fakeRaf.cancelSpy).toHaveBeenCalledTimes(2);
      expect(fakeRaf.pendingCount()).toBe(0);
      expect(ro.instances[0].disconnected).toBe(true);
    } finally {
      ro.restore();
      fakeRaf.restore();
      restoreHeights();
    }
  });

  it('uses zero-jitter CSS line-clamp during streaming even in mode="middle" and switches to JS truncation when finished', () => {
    const fakeRaf = createFakeRaf();
    const filename = 'quarterly-financial-report-q4-2026-audited-final-signed.pdf';
    const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
    const originals = keys.map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 240 });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get() {
        return ((this as HTMLElement).textContent?.length ?? 0) * 8;
      }
    });

    let probeMounts = 0;
    const origAppend = document.body.appendChild.bind(document.body);
    jest.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      if (node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true') {
        probeMounts += 1;
      }
      return origAppend(node);
    });

    try {
      const { container, rerender } = render(
        <Ellipsis mode="middle" maxLines={1} streaming>
          {filename}
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      expect(el.style.display).toBe('-webkit-box');
      expect(el.textContent).toBe(filename);
      // No measurement probe mounted while streaming
      expect(probeMounts).toBe(0);

      // Finish streaming -> immediately runs JS middle truncation
      rerender(
        <Ellipsis mode="middle" maxLines={1} streaming={false}>
          {filename}
        </Ellipsis>
      );
      expect(probeMounts).toBeGreaterThan(0);
      expect(el.querySelector('[aria-hidden="true"]')?.textContent).toContain('...');
      expect(el.querySelector('[data-ellipsis-full-text]')?.textContent).toBe(filename);

      // Re-entering streaming clears JS truncation back to CSS clamp
      rerender(
        <Ellipsis mode="middle" maxLines={1} streaming>
          {filename}
        </Ellipsis>
      );
      expect(el.style.display).toBe('-webkit-box');
      expect(el.querySelector('[data-ellipsis-full-text]')).toBeNull();
    } finally {
      fakeRaf.restore();
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    }
  });

  it('wires aria-controls on sibling toggles, respects explicit id, and omits aria-controls on inline toggles', () => {
    const restoreHeights = mockHeights(
      () => 40,
      () => 90
    );
    try {
      const { container, rerender } = render(
        <Ellipsis expandable>Long overflowing content for aria controls testing.</Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      const btn = screen.getByRole('button', { name: 'Show more' });
      expect(el.id).toBeTruthy();
      expect(btn).toHaveAttribute('aria-controls', el.id);
      expect(btn).toHaveAttribute('aria-expanded', 'false');

      // Explicit id is preserved and linked
      rerender(
        <Ellipsis id="custom-summary" expandable>
          Long overflowing content for aria controls testing.
        </Ellipsis>
      );
      expect(el.id).toBe('custom-summary');
      expect(screen.getByRole('button', { name: 'Show more' })).toHaveAttribute(
        'aria-controls',
        'custom-summary'
      );

      // Inline toggle lives inside container, so omit circular aria-controls
      rerender(
        <Ellipsis id="inline-summary" expandable inlineToggle>
          Long overflowing content for aria controls testing.
        </Ellipsis>
      );
      expect(screen.getByRole('button', { name: 'Show more' })).not.toHaveAttribute('aria-controls');
    } finally {
      restoreHeights();
    }
  });

  it('rebinds ResizeObserver when the polymorphic `as` tag changes and forwards React 19 ref cleanups', () => {
    const ro = createFakeResizeObserver();
    const restoreHeights = mockHeights(
      () => 40,
      () => 90
    );
    const refCleanup = jest.fn();
    const mountedNodes: Array<HTMLElement | null> = [];
    const refCb = (node: HTMLElement | null) => {
      mountedNodes.push(node);
      return refCleanup;
    };

    try {
      const { rerender, unmount } = render(
        <Ellipsis as="div" mode="end" expandable ref={refCb}>
          Some overflowing text
        </Ellipsis>
      );
      expect(ro.instances).toHaveLength(1);
      expect(mountedNodes[0]?.tagName).toBe('DIV');

      // Swap polymorphic element from div -> p
      rerender(
        <Ellipsis as="p" mode="end" expandable ref={refCb}>
          Some overflowing text
        </Ellipsis>
      );
      expect(ro.instances[0].disconnected).toBe(true);
      expect(ro.instances).toHaveLength(2);
      expect(ro.instances[1].observed[0].tagName).toBe('P');
      if (supportsRefCleanup) expect(refCleanup).toHaveBeenCalledTimes(1);

      unmount();
      expect(ro.instances[1].disconnected).toBe(true);
      if (supportsRefCleanup) expect(refCleanup).toHaveBeenCalledTimes(2);
      else expect(mountedNodes[mountedNodes.length - 1]).toBeNull();
    } finally {
      ro.restore();
      restoreHeights();
    }
  });

  it('rebinds ResizeObserver in JS-measured mode when `as` changes and strips id from cloned toggle probe', () => {
    const ro = createFakeResizeObserver();
    const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
    const originals = keys.map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return ((this as HTMLElement).textContent?.length ?? 0) > 30 ? 80 : 40;
      }
    });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 240 });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 240 });

    const seenClones: HTMLElement[] = [];
    const origClone = HTMLElement.prototype.cloneNode;
    jest.spyOn(HTMLElement.prototype, 'cloneNode').mockImplementation(function (
      this: HTMLElement,
      deep?: boolean
    ) {
      const cloned = origClone.call(this, deep) as HTMLElement;
      if (this.tagName === 'SPAN' && this.style.whiteSpace === 'nowrap') {
        seenClones.push(cloned);
      }
      return cloned;
    });

    try {
      const { rerender } = render(
        <Ellipsis
          as="div"
          mode="end"
          expandable
          inlineToggle
          alwaysShowToggle
          renderToggle={({ toggle }) => (
            <button type="button" onClick={toggle}>
              More
            </button>
          )}
        >
          This is a long enough text to trigger binary search measurement.
        </Ellipsis>
      );
      expect(ro.instances).toHaveLength(1);
      rerender(
        <Ellipsis
          as="p"
          mode="end"
          expandable
          inlineToggle
          alwaysShowToggle
          renderToggle={({ toggle }) => (
            <button type="button" onClick={toggle}>
              More
            </button>
          )}
        >
          This is a long enough text to trigger binary search measurement.
        </Ellipsis>
      );
      expect(ro.instances[0].disconnected).toBe(true);
      expect(ro.instances).toHaveLength(2);
      expect(ro.instances[1].observed[0].tagName).toBe('P');
      expect(seenClones.length).toBeGreaterThan(0);
      expect(seenClones[0].getAttribute('id')).toBeNull();
    } finally {
      ro.restore();
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    }
  });

  it('skips Intl.Segmenter work in CSS clamp / streaming mode and caches Segmenter across JS updates', () => {
    const origSegmenter = (Intl as { Segmenter?: unknown }).Segmenter;
    let ctorCalls = 0;
    let segmentCalls = 0;
    (Intl as { Segmenter?: unknown }).Segmenter = class {
      constructor() {
        ctorCalls += 1;
      }
      segment(input: string) {
        segmentCalls += 1;
        return Array.from(input, (segment) => ({ segment }));
      }
    };

    const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
    const originals = keys.map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 200 });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get() {
        return ((this as HTMLElement).textContent?.length ?? 0) * 8;
      }
    });

    try {
      const { rerender } = render(
        <Ellipsis maxLines={2} streaming>
          Streaming token 1
        </Ellipsis>
      );
      rerender(
        <Ellipsis maxLines={2} streaming>
          Streaming token 1 token 2 token 3
        </Ellipsis>
      );
      expect(ctorCalls).toBe(0);
      expect(segmentCalls).toBe(0);

      // Now in JS middle mode, Segmenter is constructed only once across multiple updates
      rerender(
        <Ellipsis mode="middle" maxLines={1}>
          first-very-long-filename-for-segmenter-cache-check.pdf
        </Ellipsis>
      );
      rerender(
        <Ellipsis mode="middle" maxLines={1}>
          second-very-long-filename-for-segmenter-cache-check.pdf
        </Ellipsis>
      );
      expect(ctorCalls).toBe(1);
      expect(segmentCalls).toBe(2);
    } finally {
      (Intl as { Segmenter?: unknown }).Segmenter = origSegmenter;
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    }
  });

  it('ignores late stale rAF callbacks after streaming exit or cancel', () => {
    const savedCallbacks: FrameRequestCallback[] = [];
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = jest.fn((cb: FrameRequestCallback) => {
      savedCallbacks.push(cb);
      return savedCallbacks.length;
    });
    // Deliberately no-op cancel to verify token guard prevents stale callback execution
    window.cancelAnimationFrame = jest.fn();

    let reads = 0;
    const restoreHeights = mockHeights(
      () => 40,
      () => 90,
      () => {
        reads += 1;
      }
    );

    try {
      const { rerender } = render(
        <Ellipsis maxLines={2} streaming expandable>
          Initial stream
        </Ellipsis>
      );
      expect(savedCallbacks).toHaveLength(1);
      expect(reads).toBe(0);

      rerender(
        <Ellipsis maxLines={2} streaming={false} expandable>
          Final text
        </Ellipsis>
      );
      expect(reads).toBe(1);

      // Invoking the stale rAF callback after exit must be a no-op
      act(() => {
        savedCallbacks[0](32);
      });
      expect(reads).toBe(1);
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      restoreHeights();
    }
  });

  it('falls back gracefully when requestAnimationFrame is unavailable during streaming', () => {
    const origRaf = window.requestAnimationFrame;
    const origGlobalRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
    (window as { requestAnimationFrame?: unknown }).requestAnimationFrame = undefined;
    (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = undefined;

    const restoreHeights = mockHeights(
      () => 40,
      () => 90
    );
    const onTruncateChange = jest.fn();

    try {
      render(
        <Ellipsis maxLines={2} streaming onTruncateChange={onTruncateChange}>
          No rAF environment
        </Ellipsis>
      );
      expect(onTruncateChange).toHaveBeenCalledWith(true);
    } finally {
      window.requestAnimationFrame = origRaf;
      (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = origGlobalRaf;
      restoreHeights();
    }
  });

  it('works cleanly with empty children, numeric 0, and circular toggleStyle objects', () => {
    const restoreHeights = mockHeights(
      () => 40,
      () => 90
    );
    const circular: Record<string, unknown> = { color: 'red' };
    circular.self = circular;

    try {
      const { container, rerender } = render(
        <Ellipsis expandable toggleStyle={circular as React.CSSProperties}>
          {0}
        </Ellipsis>
      );
      expect(container.firstChild).toHaveTextContent('0');
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();

      rerender(<Ellipsis expandable>{''}</Ellipsis>);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    } finally {
      restoreHeights();
    }
  });

  it('fires onTruncateChange once under React.StrictMode during streaming', () => {
    const fakeRaf = createFakeRaf();
    const restoreHeights = mockHeights(
      () => 40,
      () => 90
    );
    const onTruncateChange = jest.fn();

    try {
      render(
        <React.StrictMode>
          <Ellipsis maxLines={2} streaming expandable onTruncateChange={onTruncateChange}>
            StrictMode streaming copy
          </Ellipsis>
        </React.StrictMode>
      );
      expect(fakeRaf.pendingCount()).toBe(1);
      act(() => {
        fakeRaf.flushAll();
      });
      expect(onTruncateChange).toHaveBeenCalledTimes(1);
      expect(onTruncateChange).toHaveBeenCalledWith(true);
    } finally {
      fakeRaf.restore();
      restoreHeights();
    }
  });

  it('uses ownerDocument.defaultView requestAnimationFrame / cancelAnimationFrame in iframes', () => {
    const iframe = document.createElement('iframe');
    document.body.appendChild(iframe);
    const iframeDoc = iframe.contentDocument!;
    const iframeWin = iframe.contentWindow! as unknown as Window & typeof globalThis;
    const iframeContainer = iframeDoc.createElement('div');
    iframeDoc.body.appendChild(iframeContainer);

    let nextId = 1;
    const queue = new Map<number, FrameRequestCallback>();
    const iframeRaf = jest.fn((cb: FrameRequestCallback) => {
      const id = nextId++;
      queue.set(id, cb);
      return id;
    });
    const iframeCaf = jest.fn((id: number) => {
      queue.delete(id);
    });
    const winRafSpy = jest.spyOn(window, 'requestAnimationFrame');
    iframeWin.requestAnimationFrame = iframeRaf;
    iframeWin.cancelAnimationFrame = iframeCaf;

    try {
      const { unmount } = render(
        <Ellipsis maxLines={2} streaming expandable>
          Iframe streaming content
        </Ellipsis>,
        { container: iframeContainer }
      );
      expect(iframeRaf).toHaveBeenCalledTimes(1);
      expect(winRafSpy).not.toHaveBeenCalled();

      unmount();
      expect(iframeCaf).toHaveBeenCalledTimes(1);
    } finally {
      winRafSpy.mockRestore();
      iframe.remove();
    }
  });
});
