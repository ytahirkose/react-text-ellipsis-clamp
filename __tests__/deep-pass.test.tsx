import React, { useRef } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis, useTruncation } from '../src/index';

type Restore = () => void;

const sentence =
  'Agents stream long answers into chat bubbles and every bubble needs a tidy clamp at the end';

/** Layout mock: text costs 8px per character and every element is one 20px line, so overflow is width-driven. */
function mockLayout(container: { width: number }): Restore {
  const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth', 'offsetWidth'] as const;
  const originals = keys.map(
    (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
  );
  const width = (): number => container.width;
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: width });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: width });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get() {
      return ((this as HTMLElement).textContent?.length ?? 0) * 8;
    }
  });
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    }
  };
}

function fakeResizeObserver() {
  const original = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  const callbacks = new Set<() => void>();
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    cb: () => void;
    constructor(cb: () => void) {
      this.cb = cb;
    }
    observe() {
      callbacks.add(this.cb);
    }
    disconnect() {
      callbacks.delete(this.cb);
    }
  };
  return {
    fire: () => act(() => callbacks.forEach((cb) => cb())),
    size: () => callbacks.size,
    restore: () => {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = original;
    }
  };
}

function fakeFontFaceSet(): { fonts: EventTarget; restore: Restore } {
  const fonts = new EventTarget();
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  return {
    fonts,
    restore: () => {
      delete (document as unknown as Record<string, unknown>).fonts;
    }
  };
}


/** Font-load re-measurement is coalesced to one frame; run frames synchronously in these tests. */
function syncRaf(): void {
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(0);
    return 1;
  });
}

const visibleText = (el: HTMLElement): string =>
  el.querySelector('[aria-hidden="true"]')?.textContent ?? el.textContent ?? '';

describe('deep-pass regressions', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('still re-truncates when the container really shrinks', () => {
    const container = { width: 300 };
    const restore = mockLayout(container);
    const ro = fakeResizeObserver();
    try {
      const { container: root } = render(<Ellipsis maxLines={1} mode="middle">{sentence}</Ellipsis>);
      const el = root.firstChild as HTMLElement;
      const wide = visibleText(el);
      container.width = 160;
      ro.fire();
      const narrow = visibleText(el);
      expect(narrow.length).toBeLessThan(wide.length);
      expect(narrow.length * 8).toBeLessThanOrEqual(161);
      container.width = 300;
      ro.fire();
      expect(visibleText(el)).toBe(wide);
    } finally {
      ro.restore();
      restore();
    }
  });

  it('measures the layout width, not the transformed (scaled) width', () => {
    const container = { width: 240 };
    const restore = mockLayout(container);
    try {
      const reference = render(<Ellipsis maxLines={1} mode="middle">{sentence}</Ellipsis>);
      const expected = visibleText(reference.container.firstChild as HTMLElement);
      reference.unmount();

      // e.g. a dialog that opens with `transform: scale(.5)`: getBoundingClientRect() reports the
      // scaled width, and ResizeObserver never fires when the transform animates back to 1.
      jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
      ) {
        return { width: this.offsetWidth / 2, height: 20 } as DOMRect;
      });
      const scaled = render(<Ellipsis maxLines={1} mode="middle">{sentence}</Ellipsis>);
      expect(visibleText(scaled.container.firstChild as HTMLElement)).toBe(expected);
    } finally {
      restore();
    }
  });

  it('re-measures JS truncation when web fonts finish loading', () => {
    syncRaf();
    const container = { width: 240 };
    const restore = mockLayout(container);
    const fontSet = fakeFontFaceSet();
    const ro = fakeResizeObserver();
    try {
      const { container: root, unmount } = render(
        <Ellipsis maxLines={1} mode="start">{sentence}</Ellipsis>
      );
      const el = root.firstChild as HTMLElement;
      const before = visibleText(el);
      // Simulate narrower glyph metrics after the web font swaps in (box size is unchanged, so
      // ResizeObserver stays silent).
      container.width = 400;
      act(() => {
        fontSet.fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(visibleText(el).length).toBeGreaterThan(before.length);

      const removeSpy = jest.spyOn(fontSet.fonts, 'removeEventListener');
      unmount();
      expect(removeSpy).toHaveBeenCalledWith('loadingdone', expect.any(Function));
    } finally {
      ro.restore();
      fontSet.restore();
      restore();
    }
  });

  it('useTruncation re-checks overflow when web fonts finish loading', () => {
    syncRaf();
    const fontSet = fakeFontFaceSet();
    const ro = fakeResizeObserver();
    let scrollHeight = 20;
    const originals = (['clientHeight', 'scrollHeight'] as const).map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight
    });
    try {
      const el = document.createElement('p');
      document.body.appendChild(el);
      const { result } = renderHook(() => {
        const ref = useRef<HTMLElement>(el);
        return useTruncation(ref, { maxLines: 2 });
      });
      expect(result.current.isTruncated).toBe(false);
      scrollHeight = 90;
      act(() => {
        fontSet.fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(result.current.isTruncated).toBe(true);
      el.remove();
    } finally {
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
      ro.restore();
      fontSet.restore();
    }
  });
});
