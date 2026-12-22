import React from 'react';
import { act, render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/index';

// Regression tests for the 1.8.0 review (B2, B3, B4, B5, B6, font-load coalescing, data-expanded).

type Restore = () => void;

const sentence =
  'Agents stream long answers into chat bubbles and every bubble needs a tidy clamp at the end';

/** Layout mock: text costs 8px per character and every element is one 20px line. */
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
    restore: () => {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = original;
    }
  };
}

/** Manual requestAnimationFrame queue on `window` (the owner window of every test element). */
function manualRaf() {
  const queue = new Map<number, FrameRequestCallback>();
  let next = 1;
  const raf = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    const id = next++;
    queue.set(id, cb);
    return id;
  });
  const caf = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    queue.delete(id);
  });
  return {
    pending: () => queue.size,
    flush: () =>
      act(() => {
        const callbacks = [...queue.values()];
        queue.clear();
        callbacks.forEach((cb) => cb(0));
      }),
    restore: () => {
      raf.mockRestore();
      caf.mockRestore();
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

const visibleText = (el: HTMLElement): string =>
  el.querySelector('[aria-hidden="true"]')?.textContent ?? el.textContent ?? '';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('B2: JS modes on inline elements', () => {
  it('renders inline tags as block boxes in JS modes so they can be measured', () => {
    const { container } = render(
      <Ellipsis as="span" mode="middle" maxLines={1}>
        {sentence}
      </Ellipsis>
    );
    expect(container.firstChild).toHaveStyle({ display: 'block' });
  });

  it('applies to every JS mode trigger (wordBoundary, inlineToggle) and to other inline tags', () => {
    const { container } = render(
      <>
        <Ellipsis as="a" href="#x" wordBoundary maxLines={1}>
          {sentence}
        </Ellipsis>
        <Ellipsis as="code" expandable inlineToggle maxLines={1}>
          {sentence}
        </Ellipsis>
      </>
    );
    const [a, code] = Array.from(container.querySelectorAll('a, code')) as HTMLElement[];
    expect(a.style.display).toBe('block');
    expect(code.style.display).toBe('block');
  });

  it("lets the user's style.display win", () => {
    const { container } = render(
      <Ellipsis as="span" mode="middle" maxLines={1} style={{ display: 'inline-block', width: 200 }}>
        {sentence}
      </Ellipsis>
    );
    expect((container.firstChild as HTMLElement).style.display).toBe('inline-block');
  });

  it('leaves block tags and the CSS end clamp untouched', () => {
    const { container } = render(
      <>
        <Ellipsis as="li" mode="middle" maxLines={1}>
          {sentence}
        </Ellipsis>
        <Ellipsis as="span" maxLines={2}>
          {sentence}
        </Ellipsis>
      </>
    );
    const [li, span] = Array.from(container.querySelectorAll('li, span')) as HTMLElement[];
    expect(li.style.display).toBe('');
    expect(span.style.display).toBe('-webkit-box');
  });

  it('truncates a span in mode="middle" once it has a box', () => {
    const restore = mockLayout({ width: 160 });
    try {
      const { container } = render(
        <Ellipsis as="span" mode="middle" maxLines={1}>
          {sentence}
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      expect(el).toHaveAttribute('data-truncated', 'true');
      expect(visibleText(el)).toContain('...');
    } finally {
      restore();
    }
  });
});

describe('B3: shrink guard for JS modes', () => {
  it('adds min-width: 0 in JS modes (flex/grid items can shrink below the full text)', () => {
    const { container } = render(
      <Ellipsis mode="start" maxLines={1}>
        {sentence}
      </Ellipsis>
    );
    expect((container.firstChild as HTMLElement).style.minWidth).toMatch(/^0(px)?$/);
  });

  it('does not add min-width to the CSS end clamp', () => {
    const { container } = render(<Ellipsis maxLines={2}>{sentence}</Ellipsis>);
    expect((container.firstChild as HTMLElement).style.minWidth).toBe('');
  });
});

describe('B4: copying JS-truncated text', () => {
  it('makes the visible shortened copy unselectable so a copy yields the full text once', () => {
    const restore = mockLayout({ width: 160 });
    try {
      const { container } = render(
        <Ellipsis mode="middle" maxLines={1}>
          {sentence}
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      const shortened = el.querySelector('[aria-hidden="true"]') as HTMLElement;
      expect(shortened.style.userSelect).toBe('none');
      // Screen readers: the shortened copy is hidden, the full text exists exactly once.
      const full = el.querySelectorAll('[data-ellipsis-full-text]');
      expect(full).toHaveLength(1);
      expect(full[0].textContent).toBe(sentence);
      expect(full[0].closest('[aria-hidden="true"]')).toBeNull();
    } finally {
      restore();
    }
  });

  it('renders plain selectable children once expanded', () => {
    const restore = mockLayout({ width: 160 });
    try {
      const { container, getByRole } = render(
        <Ellipsis mode="middle" maxLines={1} expandable>
          {sentence}
        </Ellipsis>
      );
      act(() => getByRole('button').click());
      const el = container.firstChild as HTMLElement;
      expect(el.querySelector('[aria-hidden="true"]')).toBeNull();
      expect(el.querySelector('[data-ellipsis-full-text]')).toBeNull();
      expect(el.textContent).toBe(sentence);
    } finally {
      restore();
    }
  });
});

describe('B5: measurement probe inherits language and direction', () => {
  it('copies the nearest lang and the computed direction onto the probe', () => {
    const restore = mockLayout({ width: 160 });
    const probes: HTMLElement[] = [];
    const append = document.body.appendChild.bind(document.body);
    jest.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      if (node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true') {
        probes.push(node);
      }
      return append(node);
    });
    try {
      render(
        <div lang="de">
          <Ellipsis mode="start" maxLines={1} style={{ direction: 'rtl' }}>
            {sentence}
          </Ellipsis>
        </div>
      );
      expect(probes.length).toBeGreaterThan(0);
      expect(probes[0].lang).toBe('de');
      // Direction travels as the computed `direction` style (inline style beats a dir attribute).
      expect(probes[0].style.direction).toBe('rtl');
    } finally {
      restore();
    }
  });
});

describe('B6: no forced layout on identical re-renders with non-string children', () => {
  function countScrollHeightReads(): { reads: () => number; restore: Restore } {
    let reads = 0;
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        reads++;
        return 0;
      }
    });
    return {
      reads: () => reads,
      restore: () => {
        if (original) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', original);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight;
      }
    };
  }

  it('does not re-measure when array or element children are re-created with the same content', () => {
    const counter = countScrollHeightReads();
    try {
      const count = 3;
      const { rerender } = render(
        <Ellipsis maxLines={2} expandable>
          {count} items <b>bold</b>
        </Ellipsis>
      );
      const before = counter.reads();
      for (let i = 0; i < 5; i++) {
        rerender(
          <Ellipsis maxLines={2} expandable>
            {count} items <b>bold</b>
          </Ellipsis>
        );
      }
      expect(counter.reads() - before).toBe(0);
    } finally {
      counter.restore();
    }
  });

  it('re-measures when the text or the structure changes', () => {
    const counter = countScrollHeightReads();
    try {
      const { rerender } = render(
        <Ellipsis maxLines={2} expandable>
          one <b>two</b>
        </Ellipsis>
      );
      let before = counter.reads();
      rerender(
        <Ellipsis maxLines={2} expandable>
          one <b>three</b>
        </Ellipsis>
      );
      expect(counter.reads()).toBeGreaterThan(before);
      before = counter.reads();
      rerender(
        <Ellipsis maxLines={2} expandable>
          one <b>three</b>
          <img alt="" />
        </Ellipsis>
      );
      expect(counter.reads()).toBeGreaterThan(before);
    } finally {
      counter.restore();
    }
  });

  it('treats component children as opaque and re-measures them on every render (like 1.7)', () => {
    const counter = countScrollHeightReads();
    const Message = ({ text }: { text: string }) => <p>{text}</p>;
    const Memo = React.memo(Message);
    try {
      for (const Child of [Message, Memo]) {
        const { rerender, unmount } = render(
          <Ellipsis maxLines={2} expandable>
            <Child text="Hello" />
          </Ellipsis>
        );
        const before = counter.reads();
        rerender(
          <Ellipsis maxLines={2} expandable>
            <Child text="Hello" />
          </Ellipsis>
        );
        // A component may render different text from context, a store or module state with the
        // same props, so only host-element trees are compared by value.
        expect(counter.reads()).toBeGreaterThan(before);
        unmount();
      }
    } finally {
      counter.restore();
    }
  });

  it('re-measures when inline styles of host children change but not for new handler functions', () => {
    const counter = countScrollHeightReads();
    try {
      const { rerender } = render(
        <Ellipsis maxLines={2} expandable>
          <span style={{ fontSize: 12 }} onClick={() => undefined}>
            text
          </span>
        </Ellipsis>
      );
      let before = counter.reads();
      rerender(
        <Ellipsis maxLines={2} expandable>
          <span style={{ fontSize: 12 }} onClick={() => undefined}>
            text
          </span>
        </Ellipsis>
      );
      expect(counter.reads()).toBe(before);
      before = counter.reads();
      rerender(
        <Ellipsis maxLines={2} expandable>
          <span style={{ fontSize: 20 }}>text</span>
        </Ellipsis>
      );
      expect(counter.reads()).toBeGreaterThan(before);
    } finally {
      counter.restore();
    }
  });

  it('ignores ref props on host children (React 19 passes ref as a prop)', () => {
    const counter = countScrollHeightReads();
    const ref = React.createRef<HTMLSpanElement>();
    try {
      const { rerender } = render(
        <Ellipsis maxLines={2} expandable>
          <span ref={ref}>text</span>
        </Ellipsis>
      );
      expect(ref.current).not.toBeNull();
      const before = counter.reads();
      rerender(
        <Ellipsis maxLines={2} expandable>
          <span ref={ref}>text</span>
        </Ellipsis>
      );
      expect(counter.reads()).toBe(before);
    } finally {
      counter.restore();
    }
  });

  it('always renders the new children even when only props of a child change', () => {
    const { container, rerender } = render(
      <Ellipsis maxLines={2}>
        see <a href="/a">docs</a>
      </Ellipsis>
    );
    rerender(
      <Ellipsis maxLines={2}>
        see <a href="/b">docs</a>
      </Ellipsis>
    );
    expect(container.querySelector('a')).toHaveAttribute('href', '/b');
  });

  it('still re-measures on resize with element children', () => {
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
      // Overflow is only measured when something consumes it (expandable, tooltip, onTruncateChange).
      const { container } = render(
        <Ellipsis maxLines={2} onTruncateChange={() => undefined}>
          see <a href="/a">docs</a>
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      expect(el).not.toHaveAttribute('data-truncated');
      scrollHeight = 90;
      ro.fire();
      expect(el).toHaveAttribute('data-truncated', 'true');
    } finally {
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
      ro.restore();
    }
  });
});

describe('font-load re-measurement is coalesced', () => {
  it('runs one measurement per frame for a burst of loadingdone events and cancels on unmount', () => {
    const container = { width: 240 };
    const restore = mockLayout(container);
    const fontSet = fakeFontFaceSet();
    const ro = fakeResizeObserver();
    const raf = manualRaf();
    try {
      const { container: root, unmount } = render(
        <Ellipsis maxLines={1} mode="start">
          {sentence}
        </Ellipsis>
      );
      const el = root.firstChild as HTMLElement;
      const before = visibleText(el);
      container.width = 400;
      act(() => {
        for (let i = 0; i < 5; i++) fontSet.fonts.dispatchEvent(new Event('loadingdone'));
      });
      // Nothing measured synchronously; a single frame is queued for the whole burst.
      expect(visibleText(el)).toBe(before);
      expect(raf.pending()).toBe(1);
      raf.flush();
      expect(visibleText(el).length).toBeGreaterThan(before.length);

      act(() => {
        fontSet.fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(raf.pending()).toBe(1);
      unmount();
      expect(raf.pending()).toBe(0);
    } finally {
      raf.restore();
      ro.restore();
      fontSet.restore();
      restore();
    }
  });
});

describe('data-expanded', () => {
  it('is present only while expanded and can be overridden', () => {
    const { container, getByRole, rerender } = render(
      <Ellipsis maxLines={2} expandable alwaysShowToggle>
        {sentence}
      </Ellipsis>
    );
    const el = container.firstChild as HTMLElement;
    expect(el).not.toHaveAttribute('data-expanded');
    act(() => getByRole('button').click());
    expect(el).toHaveAttribute('data-expanded', 'true');
    rerender(
      <Ellipsis maxLines={2} expandable alwaysShowToggle data-expanded="custom">
        {sentence}
      </Ellipsis>
    );
    expect(el).toHaveAttribute('data-expanded', 'custom');
  });

  it('follows the controlled expanded prop', () => {
    const { container } = render(
      <Ellipsis maxLines={2} expanded>
        {sentence}
      </Ellipsis>
    );
    expect(container.firstChild).toHaveAttribute('data-expanded', 'true');
  });
});

describe('review fixes', () => {
  function mockTextLayout(): Restore {
    const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
    const originals = keys.map(
      (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 100 });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 100 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return ((this as HTMLElement).textContent ?? '').length > 10 ? 40 : 20;
      }
    });
    return () => {
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
      }
    };
  }

  it('F1: re-measures when a component child changes its text through context (i18n locale switch)', () => {
    const restore = mockTextLayout();
    const Locale = React.createContext('en');
    const messages: Record<string, string> = { en: 'Hi', de: 'Guten Tag, wie geht es Ihnen heute' };
    const T = () => <>{messages[React.useContext(Locale)]}</>;
    const App = ({ locale }: { locale: string }) => (
      <Locale.Provider value={locale}>
        <Ellipsis maxLines={1} expandable>
          <T />
        </Ellipsis>
      </Locale.Provider>
    );
    try {
      const { container, rerender, queryByRole } = render(<App locale="en" />);
      expect(container.querySelector('[data-truncated]')).toBeNull();
      expect(queryByRole('button')).toBeNull();
      rerender(<App locale="de" />);
      expect(container.querySelector('[data-truncated]')).not.toBeNull();
      expect(queryByRole('button')).not.toBeNull();
    } finally {
      restore();
    }
  });

  it('F2: tolerates a getComputedStyle stub without getPropertyValue', () => {
    const restore = mockLayout({ width: 160 });
    jest
      .spyOn(window, 'getComputedStyle')
      .mockImplementation(() => ({ lineHeight: '20px', whiteSpace: 'normal' }) as CSSStyleDeclaration);
    try {
      expect(() =>
        render(
          <Ellipsis mode="middle" maxLines={1}>
            {sentence}
          </Ellipsis>
        )
      ).not.toThrow();
    } finally {
      restore();
    }
  });

  it('F3: does not build a content signature when nothing is measured', () => {
    const { rerender } = render(
      <Ellipsis maxLines={2}>
        <a href="/a" style={{ color: 'red' }}>
          docs
        </a>
      </Ellipsis>
    );
    const stringify = jest.spyOn(JSON, 'stringify');
    rerender(
      <Ellipsis maxLines={2}>
        <a href="/a" style={{ color: 'red' }}>
          docs
        </a>
      </Ellipsis>
    );
    expect(stringify).not.toHaveBeenCalled();
  });

  it('F4: min-width: 0 applies only while collapsed', () => {
    const { container, getByRole } = render(
      <Ellipsis mode="middle" maxLines={1} expandable alwaysShowToggle>
        {sentence}
      </Ellipsis>
    );
    const el = container.firstChild as HTMLElement;
    expect(el.style.minWidth).toMatch(/^0(px)?$/);
    act(() => getByRole('button').click());
    expect(el.style.minWidth).toBe('');
  });

  it('F5: covers the less common inline tags too', () => {
    const { container } = render(
      <>
        <Ellipsis as="del" mode="middle" maxLines={1}>
          {sentence}
        </Ellipsis>
        <Ellipsis as="output" mode="start" maxLines={1}>
          {sentence}
        </Ellipsis>
      </>
    );
    for (const el of Array.from(container.querySelectorAll('del, output')) as HTMLElement[]) {
      expect(el.style.display).toBe('block');
    }
  });

  it('F9: respects lang="" (explicitly unknown language) on an ancestor', () => {
    const restore = mockLayout({ width: 160 });
    const probes: HTMLElement[] = [];
    const append = document.body.appendChild.bind(document.body);
    jest.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      if (node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true') probes.push(node);
      return append(node);
    });
    try {
      render(
        <div lang="">
          <Ellipsis mode="start" maxLines={1}>
            {sentence}
          </Ellipsis>
        </div>
      );
      expect(probes.length).toBeGreaterThan(0);
      expect(probes[0].getAttribute('lang')).toBe('');
    } finally {
      restore();
    }
  });

  it('F10: text containing control characters cannot collide with structure', () => {
    let reads = 0;
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        reads++;
        return 0;
      }
    });
    try {
      const { rerender } = render(<Ellipsis maxLines={2} expandable>{['a\u0000b']}</Ellipsis>);
      const before = reads;
      rerender(<Ellipsis maxLines={2} expandable>{['a', 'b']}</Ellipsis>);
      expect(reads).toBeGreaterThan(before);
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight;
    }
  });

  it('F11: dev warnings are silent in production', () => {
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(
        <Ellipsis mode="middle" maxLines={1}>
          <b>rich</b> child
        </Ellipsis>
      );
      expect(warn).not.toHaveBeenCalled();
    } finally {
      process.env.NODE_ENV = env;
    }
  });
});
