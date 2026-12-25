import React from 'react';
import { act, render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/Ellipsis';

type Layout = Partial<Record<'clientHeight' | 'scrollHeight' | 'clientWidth' | 'scrollWidth', number>>;

const text = 'quarterly-financial-report-q4-2026-audited-final-signed.pdf';
const layout: Layout = {};
const restores: (() => void)[] = [];

function stub(target: object, prop: string, descriptor: PropertyDescriptor): void {
  const original = Object.getOwnPropertyDescriptor(target, prop);
  Object.defineProperty(target, prop, { configurable: true, ...descriptor });
  restores.push(() => {
    if (original) Object.defineProperty(target, prop, original);
    else delete (target as Record<string, unknown>)[prop];
  });
}

beforeEach(() => {
  Object.assign(layout, { clientHeight: 40, scrollHeight: 40, clientWidth: 200, scrollWidth: 200 });
  for (const key of ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth'] as const) {
    stub(HTMLElement.prototype, key, { get: () => layout[key] });
  }
});

afterEach(() => {
  while (restores.length) restores.pop()!();
});

/** Collects every off-screen probe that is mounted on <body> while `run` executes. */
function captureProbes(run: () => void): HTMLElement[] {
  const probes: HTMLElement[] = [];
  const remove = document.body.removeChild.bind(document.body);
  const spy = jest.spyOn(document.body, 'removeChild').mockImplementation(((node: Node) => {
    if ((node as HTMLElement).getAttribute?.('aria-hidden') === 'true') {
      probes.push(node.cloneNode(true) as HTMLElement);
    }
    return remove(node);
  }) as typeof document.body.removeChild);
  try {
    run();
  } finally {
    spy.mockRestore();
  }
  return probes;
}

describe('CSS clamp', () => {
  it('never sets the unprefixed line-clamp (WebKit 27 then drops hidden lines from scrollHeight)', () => {
    const cssProps: string[] = [];
    const proto = Object.getPrototypeOf(document.createElement('div').style) as object;
    stub(proto, 'lineClamp', { set: () => cssProps.push('lineClamp'), get: () => '' });
    render(<Ellipsis maxLines={3}>{text}</Ellipsis>);
    expect(cssProps).toEqual([]);
  });

  it('does not report glyph overhang of a tight line height as overflow', () => {
    stub(Range.prototype, 'getClientRects', { value: () => [{ height: 54 }] });
    Object.assign(layout, { clientHeight: 48, scrollHeight: 51 });
    const style = { fontSize: 48, lineHeight: '48px' };
    const fits = render(
      <Ellipsis maxLines={1} expandable style={style}>
        Typography
      </Ellipsis>
    );
    expect(fits.queryByRole('button')).toBeNull();
    fits.unmount();

    // The same excess without an overhang is a real cut (e.g. a max-height box).
    stub(Range.prototype, 'getClientRects', { value: () => [{ height: 48 }] });
    const cut = render(
      <Ellipsis maxLines={1} expandable style={style}>
        Typography
      </Ellipsis>
    );
    expect(cut.queryByRole('button')).not.toBeNull();
  });

  it('re-measures when only style or className changes', () => {
    const ui = (fontSize: number, className?: string) => (
      <Ellipsis data-testid="t" tooltip className={className} style={{ fontSize, lineHeight: '24px' }}>
        {text}
      </Ellipsis>
    );
    const { getByTestId, rerender } = render(ui(12));
    expect(getByTestId('t')).not.toHaveAttribute('data-truncated');
    layout.scrollHeight = 80;
    rerender(ui(20));
    expect(getByTestId('t')).toHaveAttribute('data-truncated', 'true');
    layout.scrollHeight = 40;
    rerender(ui(20, 'small'));
    expect(getByTestId('t')).not.toHaveAttribute('data-truncated');
  });

  it('re-measures after a font batch when the browser never fires loadingdone (WebKit)', async () => {
    const fonts = Object.assign(new EventTarget(), { status: 'loaded', ready: Promise.resolve() });
    stub(document, 'fonts', { value: fonts });
    const { getByTestId } = render(
      <Ellipsis data-testid="t" tooltip>
        {text}
      </Ellipsis>
    );
    layout.scrollHeight = 80;
    await act(async () => {
      fonts.dispatchEvent(new Event('loading'));
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(getByTestId('t')).toHaveAttribute('data-truncated', 'true');
  });
});

describe('JS modes', () => {
  it('measures with the used CSS width, not the rounded offsetWidth, inside a transform', () => {
    stub(HTMLElement.prototype, 'offsetWidth', { get: () => 226 });
    stub(HTMLElement.prototype, 'getBoundingClientRect', { value: () => ({ width: 202.98, height: 20 }) });
    const probes = captureProbes(() => {
      render(
        <Ellipsis mode="middle" maxLines={1} style={{ width: '225.53px' }}>
          {text}
        </Ellipsis>
      );
    });
    expect(probes[0].style.width).toBe('225.53px');
  });

  it('measures the inline toggle with the styles it really has (descendant selectors)', () => {
    const sheet = document.createElement('style');
    sheet.textContent = '.card button { padding-left: 30px; letter-spacing: 2px; }';
    document.head.appendChild(sheet);
    restores.push(() => sheet.remove());
    layout.scrollWidth = 400;
    const probes = captureProbes(() => {
      render(
        <div className="card">
          <Ellipsis
            maxLines={2}
            expandable
            inlineToggle
            renderToggle={({ toggleProps }) => <button {...toggleProps}>More</button>}
          >
            {text}
          </Ellipsis>
        </div>
      );
    });
    const clone = probes[probes.length - 1].querySelector('button')!;
    expect(clone.style.paddingLeft).toBe('30px');
    expect(clone.style.letterSpacing).toBe('2px');
  });

  it('keeps the overflow state when streaming starts and ends', async () => {
    Object.assign(layout, { scrollHeight: 80, scrollWidth: 400 });
    const onTruncateChange = jest.fn();
    const ui = (streaming: boolean) => (
      <Ellipsis mode="middle" maxLines={1} streaming={streaming} onTruncateChange={onTruncateChange}>
        {text}
      </Ellipsis>
    );
    const frame = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    const { rerender } = render(ui(false));
    for (const streaming of [true, false, true, false]) {
      rerender(ui(streaming));
      await frame();
    }
    expect(onTruncateChange.mock.calls).toEqual([[true]]);
  });

  it('drops the JS result when switching to an unmeasured CSS clamp', () => {
    layout.scrollWidth = 400;
    const { container, rerender } = render(<Ellipsis mode="middle">{text}</Ellipsis>);
    expect(container.firstChild).toHaveAttribute('data-truncated', 'true');
    rerender(<Ellipsis>{text}</Ellipsis>);
    expect(container.firstChild).not.toHaveAttribute('data-truncated');
  });

  it('leaves the default toggle label out of copied text', () => {
    const { getByRole } = render(
      <Ellipsis expandable inlineToggle alwaysShowToggle>
        {text}
      </Ellipsis>
    );
    const { style } = getByRole('button') as HTMLElement & { style: { userSelect?: string } };
    expect(style.userSelect ?? style.webkitUserSelect).toBe('none');
  });

  // React renders bigint children as text since version 19.
  (parseInt(React.version, 10) >= 19 ? it : it.skip)('treats bigint children as plain text', () => {
    layout.scrollWidth = 400;
    const { container } = render(
      <Ellipsis mode="middle" maxLines={1} tooltip>
        {BigInt('123456789012345678901234567890')}
      </Ellipsis>
    );
    expect(container.firstChild).toHaveAttribute('title', '123456789012345678901234567890');
    expect(container.querySelector('[data-ellipsis-full-text]')).not.toBeNull();
  });
});
