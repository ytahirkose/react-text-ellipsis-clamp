import React from 'react';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/Ellipsis';

const visibleText = (el: HTMLElement) =>
  (el.querySelector('[aria-hidden="true"]') ?? el).textContent ?? '';

type Restore = () => void;

function stub(proto: object, prop: string, descriptor: PropertyDescriptor): Restore {
  const original = Object.getOwnPropertyDescriptor(proto, prop);
  Object.defineProperty(proto, prop, { configurable: true, ...descriptor });
  return () => {
    if (original) Object.defineProperty(proto, prop, original);
    else delete (proto as Record<string, unknown>)[prop];
  };
}

type ModelOptions = {
  /** Extra scrollHeight (not line-box height) of the probe: glyphs sticking out of the line boxes. */
  scrollExtra?: (probe: HTMLElement, lineHeight: number) => number;
  /** Height of the line that holds an inline toggle (e.g. a padded 44px touch target). */
  toggleLineHeight?: number;
  /** Page-level zoom / transform on <html> or <body>: rects are scaled, CSS lengths and offset sizes are not. */
  scale?: number;
};

/**
 * Minimal layout model. 8px per character; `line-height: normal` lines are 20px, but a line that
 * contains an emoji is 26px (browsers grow `normal` line boxes for fallback fonts such as Apple /
 * Noto Color Emoji). A pixel `line-height` makes every line that tall. The rect height is the sum
 * of the line boxes; scrollHeight may additionally include glyph overflow (`scrollExtra`).
 */
function installLayoutModel(boxWidth: number, options: ModelOptions = {}): Restore {
  const isProbe = (el: HTMLElement) =>
    el.parentNode === document.body && el.getAttribute('aria-hidden') === 'true';
  const fixedLineHeight = (el: HTMLElement) =>
    /px$/.test(el.style.lineHeight) ? parseFloat(el.style.lineHeight) : 0;
  const probeHeight = (el: HTMLElement) => {
    const chars = Array.from(el.textContent ?? '');
    const width = parseFloat(el.style.width) || boxWidth;
    const perLine = el.style.whiteSpace === 'nowrap' ? Infinity : Math.max(1, Math.floor(width / 8));
    const fixed = fixedLineHeight(el);
    const hasToggle = el.children.length > 0;
    let height = 0;
    for (let i = 0; i < Math.max(1, chars.length); i += perLine === Infinity ? chars.length || 1 : perLine) {
      const end = perLine === Infinity ? chars.length : i + perLine;
      const line = chars.slice(i, end).join('');
      let lineHeight = fixed || (/\p{Extended_Pictographic}/u.test(line) ? 26 : 20);
      if (hasToggle && end >= chars.length && options.toggleLineHeight) {
        lineHeight = Math.max(lineHeight, options.toggleLineHeight);
      }
      height += lineHeight;
    }
    return height;
  };
  const restores = [
    stub(HTMLElement.prototype, 'clientWidth', { get: () => boxWidth }),
    stub(HTMLElement.prototype, 'offsetWidth', {
      get(this: HTMLElement) {
        return isProbe(this) ? Math.round(parseFloat(this.style.width) || 0) : boxWidth;
      }
    }),
    stub(HTMLElement.prototype, 'clientHeight', { get: () => 20 }),
    stub(HTMLElement.prototype, 'scrollHeight', {
      get(this: HTMLElement) {
        if (!isProbe(this)) return 20;
        return probeHeight(this) + (options.scrollExtra?.(this, fixedLineHeight(this)) ?? 0);
      }
    }),
    stub(HTMLElement.prototype, 'scrollWidth', {
      get(this: HTMLElement) {
        if (!isProbe(this)) return boxWidth;
        return this.style.whiteSpace === 'nowrap'
          ? Array.from(this.textContent ?? '').length * 8
          : parseFloat(this.style.width) || boxWidth;
      }
    }),
    stub(HTMLElement.prototype, 'getBoundingClientRect', {
      value(this: HTMLElement) {
        const scale = options.scale ?? 1;
        const height = (isProbe(this) ? probeHeight(this) : 20) * scale;
        const width = (isProbe(this) ? parseFloat(this.style.width) || 0 : boxWidth) * scale;
        return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON() {} };
      }
    })
  ];
  return () => restores.forEach((restore) => restore());
}

describe('1.8.2 regressions', () => {
  const text =
    '😀 alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho';

  it('JS modes do not over-truncate when a fallback-font glyph (emoji) makes a `line-height: normal` line taller', () => {
    const restore = installLayoutModel(240); // 30 characters per line
    try {
      const end = render(
        <Ellipsis mode="end" wordBoundary maxLines={1}>
          {text}
        </Ellipsis>
      );
      const endText = visibleText(end.container.firstChild as HTMLElement);
      // Before the fix the emoji line (26px) never fit the 20px "M" line height: only "..." was left.
      expect(endText.startsWith('😀 alpha beta')).toBe(true);
      expect(endText.endsWith('...')).toBe(true);
      expect(Array.from(endText).length).toBeLessThanOrEqual(30);

      const middle = render(
        <Ellipsis mode="middle" maxLines={1}>
          {`🎉-party-photos-${'x'.repeat(60)}-final.jpg`}
        </Ellipsis>
      );
      const middleText = visibleText(middle.container.firstChild as HTMLElement);
      expect(middleText.startsWith('🎉-party')).toBe(true);
      expect(middleText.endsWith('final.jpg')).toBe(true);
      expect(Array.from(middleText).length).toBeLessThanOrEqual(30);
      expect(Array.from(middleText).length).toBeGreaterThan(20);
    } finally {
      restore();
    }
  });
  const long = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron';

  it('compares line-box height, not scrollHeight, so glyphs sticking out of tight line boxes do not collapse the text', () => {
    // line-height: 14px for 16px text: ascenders/descenders overflow each line box by a few px.
    const restore = installLayoutModel(240, { scrollExtra: (_probe, lh) => (lh && lh < 18 ? 4 : 0) });
    try {
      const { container } = render(
        <Ellipsis mode="end" wordBoundary maxLines={1} style={{ lineHeight: '14px' }}>
          {long}
        </Ellipsis>
      );
      const shown = visibleText(container.firstChild as HTMLElement);
      // Before the fix every candidate "overflowed" (14 + 4 > 15): only "..." was left.
      expect(shown.startsWith('alpha beta')).toBe(true);
      expect(Array.from(shown).length).toBeLessThanOrEqual(30);
    } finally {
      restore();
    }
  });

  it('a toggle with a larger font than the text does not collapse inlineToggle text to "..."', () => {
    // The toggle glyphs stick out of the (pinned) line box: scrollHeight grows, the line box does not.
    const restore = installLayoutModel(240, { scrollExtra: (probe) => (probe.children.length ? 12 : 0) });
    try {
      const { container } = render(
        <Ellipsis inlineToggle expandable maxLines={2} toggleStyle={{ fontSize: 30 }}>
          {long}
        </Ellipsis>
      );
      const shown = visibleText(container.firstChild as HTMLElement);
      expect(shown.startsWith('alpha beta gamma')).toBe(true);
      expect(Array.from(shown).length).toBeGreaterThan(30);
    } finally {
      restore();
    }
  });

  it('the text-only fit check uses the text line height, not the taller toggle line', () => {
    // 48 characters = 2 lines of text (40px). A 44px toggle line must not make 2 lines fit maxLines=1.
    const restore = installLayoutModel(240, { toggleLineHeight: 44 });
    try {
      const text = 'alpha beta gamma delta epsilon zeta eta theta io';
      const { container } = render(
        <Ellipsis inlineToggle expandable maxLines={1}>
          {text}
        </Ellipsis>
      );
      const root = container.firstChild as HTMLElement;
      // Before the fix the full text was shown with no toggle (40px <= 44px + 1).
      expect(root).toHaveAttribute('data-truncated', 'true');
      expect(visibleText(root)).not.toBe(text);
      expect(container.querySelector('button')).toHaveTextContent('Show more');
    } finally {
      restore();
    }
  });

  it('the visually hidden full text sits in its own positioned inline wrapper, never the root', () => {
    const restore = installLayoutModel(240);
    try {
      const { container } = render(
        <Ellipsis mode="middle" maxLines={1} className="card-title">
          {`quarterly-report-${'x'.repeat(60)}-final.pdf`}
        </Ellipsis>
      );
      const root = container.firstChild as HTMLElement;
      const full = root.querySelector('[data-ellipsis-full-text]') as HTMLElement;
      expect(full).toHaveTextContent(`quarterly-report-${'x'.repeat(60)}-final.pdf`);
      const wrapper = full.parentElement as HTMLElement;
      expect(wrapper).not.toBe(root);
      expect(wrapper.parentElement).toBe(root);
      expect(wrapper.tagName).toBe('SPAN');
      expect(wrapper.style.position).toBe('relative');
      expect(root.style.position).toBe('');
      // The decorative shortened copy stays the first child and hidden from assistive technology.
      expect(root.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    } finally {
      restore();
    }
  });
  it.each([0.8, 1.1, 1.25, 1.5, 0.5])(
    'pins the probe line height in layout px under page-level zoom / scale %s',
    (scale) => {
      const restore = installLayoutModel(240, { scale });
      try {
        const middle = render(
          <Ellipsis mode="middle" maxLines={1}>
            {`quarterly-report-${'x'.repeat(60)}-final.pdf`}
          </Ellipsis>
        );
        const shown = visibleText(middle.container.firstChild as HTMLElement);
        // Before the fix the scaled rect height was pinned as CSS px and scaled again: "..." at
        // zoom > 1, more than maxLines at zoom < 1.
        expect(shown.startsWith('quarterly-rep')).toBe(true);
        expect(shown.endsWith('final.pdf')).toBe(true);
        expect(Array.from(shown).length).toBeLessThanOrEqual(30);
        expect(Array.from(shown).length).toBeGreaterThan(24);

        const end = render(
          <Ellipsis mode="end" wordBoundary maxLines={4}>
            {`${long} ${long} ${long} ${long} ${long}`}
          </Ellipsis>
        );
        const endText = visibleText(end.container.firstChild as HTMLElement);
        expect(Array.from(endText).length).toBeLessThanOrEqual(120);
        expect(Array.from(endText).length).toBeGreaterThan(95);
      } finally {
        restore();
      }
    }
  );

  it('re-measures inlineToggle with the real renderToggle when text grows from fitting to overflowing', () => {
    const restore = installLayoutModel(240);
    try {
      const renderToggle = jest.fn(({ toggleProps }) => (
        <button {...toggleProps} data-testid="real-toggle">
          Expand details now
        </button>
      ));
      const { rerender, queryByTestId } = render(
        <Ellipsis inlineToggle expandable maxLines={1} renderToggle={renderToggle}>
          short
        </Ellipsis>
      );
      expect(queryByTestId('real-toggle')).toBeNull();
      const callsBefore = renderToggle.mock.calls.length;
      rerender(
        <Ellipsis inlineToggle expandable maxLines={1} renderToggle={renderToggle}>
          {`${long} ${long}`}
        </Ellipsis>
      );
      expect(queryByTestId('real-toggle')).not.toBeNull();
      expect(renderToggle.mock.calls.length).toBeGreaterThan(callsBefore);
    } finally {
      restore();
    }
  });
});
