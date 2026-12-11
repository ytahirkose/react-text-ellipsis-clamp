import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/Ellipsis';

type Restore = () => void;

/** Mocks layout: every element is `boxWidth` wide, 20px tall and text costs 8px per character. */
function mockLayout(boxWidth = 240): Restore {
  const keys = ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const;
  const originals = keys.map((key) => [
    key,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)
  ] as const);
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => boxWidth
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get() {
      return ((this as HTMLElement).textContent?.length ?? 0) * 8;
    }
  });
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

/** Mocks a CSS-clamped element whose content overflows (scrollHeight > clientHeight). */
function mockOverflow(): Restore {
  const originals = (['clientHeight', 'scrollHeight'] as const).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)
  ] as const);
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 120 });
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

const filename = 'quarterly-financial-report-q4-2026-audited-final-signed.pdf';

describe('regressions (unreleased fixes)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('calls onTruncateChange exactly once per change under React.StrictMode', () => {
    const restore = mockOverflow();
    try {
      const onTruncateChange = jest.fn();
      render(
        <React.StrictMode>
          <Ellipsis expandable onTruncateChange={onTruncateChange}>
            Some long text
          </Ellipsis>
        </React.StrictMode>
      );
      expect(onTruncateChange).toHaveBeenCalledTimes(1);
      expect(onTruncateChange).toHaveBeenCalledWith(true);
    } finally {
      restore();
    }
  });

  it('does not report the initial non-truncated state', () => {
    const onTruncateChange = jest.fn();
    render(<Ellipsis onTruncateChange={onTruncateChange}>short</Ellipsis>);
    expect(onTruncateChange).not.toHaveBeenCalled();
  });

  it('keeps markup for rich children in JS modes by falling back to the CSS end clamp', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const restore = mockLayout();
    try {
      const { container } = render(
        <Ellipsis mode="middle" maxLines={1} expandable inlineToggle>
          Read the <a href="/docs">documentation</a> for {filename}
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      expect(screen.getByRole('link', { name: 'documentation' })).toBeInTheDocument();
      expect(el.style.display).toBe('-webkit-box');
      expect(el.textContent).not.toContain('...');
      // toggle falls back to a sibling below the clamped block
      expect(el.querySelector('button')).toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('plain string children'));
    } finally {
      restore();
    }
  });

  it('exposes the full text to assistive technology when JS truncation shortens it', () => {
    const restore = mockLayout();
    try {
      const { container } = render(
        <Ellipsis mode="middle" maxLines={1}>
          {filename}
        </Ellipsis>
      );
      const el = container.firstChild as HTMLElement;
      const hidden = el.querySelector('[aria-hidden="true"]') as HTMLElement;
      const fullText = el.querySelector('[data-ellipsis-full-text]') as HTMLElement;
      expect(hidden.textContent).toContain('...');
      expect(fullText.textContent).toBe(filename);
      expect(fullText.style.position).toBe('absolute');
    } finally {
      restore();
    }
  });

  it('renders the plain string (no a11y duplicate) when the text fits', () => {
    const restore = mockLayout(2000);
    try {
      const { container } = render(<Ellipsis mode="middle">{filename}</Ellipsis>);
      const el = container.firstChild as HTMLElement;
      expect(el.textContent).toBe(filename);
      expect(el.querySelector('[data-ellipsis-full-text]')).toBeNull();
    } finally {
      restore();
    }
  });

  it('does not re-measure when an inline toggleStyle object or children element is recreated', () => {
    const restore = mockLayout();
    try {
      const appendSpy = jest.spyOn(document.body, 'appendChild');
      const view = (color: string) => (
        <Ellipsis mode="middle" maxLines={1} expandable inlineToggle toggleStyle={{ color }}>
          {filename}
        </Ellipsis>
      );
      const { rerender } = render(view('red'));
      const probesAfterMount = appendSpy.mock.calls.length;
      expect(probesAfterMount).toBeGreaterThan(0);

      rerender(view('red'));
      rerender(view('red'));
      expect(appendSpy.mock.calls.length).toBe(probesAfterMount);

      rerender(view('blue'));
      expect(appendSpy.mock.calls.length).toBeGreaterThan(probesAfterMount);
    } finally {
      restore();
    }
  });

  it('mounts the probe on <body> and copies text-affecting styles such as textTransform', () => {
    const restore = mockLayout();
    try {
      const probes: HTMLElement[] = [];
      const original = document.body.appendChild.bind(document.body);
      jest.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
        if (node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true') {
          probes.push(node);
        }
        return original(node);
      });

      render(
        <section className="card">
          <Ellipsis
            mode="start"
            maxLines={1}
            style={{ textTransform: 'uppercase', wordSpacing: '4px', textIndent: '2px' }}
          >
            {filename}
          </Ellipsis>
        </section>
      );

      expect(probes.length).toBeGreaterThan(0);
      const probe = probes[0];
      expect(probe.style.textTransform).toBe('uppercase');
      expect(probe.style.wordSpacing).toBe('4px');
      expect(probe.style.textIndent).toBe('2px');
      // removed again after measuring
      expect(probe.parentNode).toBeNull();
    } finally {
      restore();
    }
  });

  it('wordBoundary snapping stays fast on long texts (linear boundary search)', () => {
    const restore = mockLayout(400);
    try {
      const longWord = 'x'.repeat(20000);
      const text = `start ${longWord} end`;
      const t0 = Date.now();
      const { container } = render(
        <Ellipsis mode="middle" maxLines={1} wordBoundary>
          {text}
        </Ellipsis>
      );
      expect(Date.now() - t0).toBeLessThan(5000);
      const hidden = (container.firstChild as HTMLElement).querySelector('[aria-hidden="true"]');
      expect(hidden?.textContent).toContain('...');
    } finally {
      restore();
    }
  });
});
