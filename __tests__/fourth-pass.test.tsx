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

/**
 * Minimal layout model of `line-height: normal`: 8px per character, 20px per line, but a line
 * that contains an emoji is 26px tall (browsers grow `normal` line boxes for fallback fonts such
 * as Apple Color Emoji / Noto Color Emoji). A pixel `line-height` makes every line that tall.
 */
function installLayoutModel(boxWidth: number): Restore {
  const isProbe = (el: HTMLElement) =>
    el.parentNode === document.body && el.getAttribute('aria-hidden') === 'true';
  const probeHeight = (el: HTMLElement) => {
    const chars = Array.from(el.textContent ?? '');
    const width = parseFloat(el.style.width) || boxWidth;
    const perLine = el.style.whiteSpace === 'nowrap' ? Infinity : Math.max(1, Math.floor(width / 8));
    const fixed = /px$/.test(el.style.lineHeight) ? parseFloat(el.style.lineHeight) : 0;
    let height = 0;
    for (let i = 0; i < Math.max(1, chars.length); i += perLine === Infinity ? chars.length || 1 : perLine) {
      const line = chars.slice(i, perLine === Infinity ? undefined : i + perLine).join('');
      height += fixed || (/\p{Extended_Pictographic}/u.test(line) ? 26 : 20);
    }
    return height;
  };
  const restores = [
    stub(HTMLElement.prototype, 'clientWidth', { get: () => boxWidth }),
    stub(HTMLElement.prototype, 'clientHeight', { get: () => 20 }),
    stub(HTMLElement.prototype, 'scrollHeight', {
      get(this: HTMLElement) {
        return isProbe(this) ? probeHeight(this) : 20;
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
        const height = isProbe(this) ? probeHeight(this) : 20;
        const width = isProbe(this) ? parseFloat(this.style.width) || 0 : boxWidth;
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
});
