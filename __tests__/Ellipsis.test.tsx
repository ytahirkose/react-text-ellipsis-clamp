import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/Ellipsis';

describe('Ellipsis', () => {
  const longText =
    'This is a very long text that should be truncated when maxLines is set to a smaller number. It contains multiple sentences and should demonstrate the ellipsis functionality properly.';

  it('renders without crashing', () => {
    render(<Ellipsis>{longText}</Ellipsis>);
    expect(screen.getByText(longText)).toBeInTheDocument();
  });

  it('applies line clamp styles when not expanded', () => {
    const { container } = render(<Ellipsis maxLines={2}>{longText}</Ellipsis>);
    const element = container.firstChild as HTMLElement;

    expect(element.style.display).toBe('-webkit-box');
    expect(element.style.overflow).toBe('hidden');
    expect(element.style.textOverflow).toBe('ellipsis');
  });

  it('renders as different HTML elements with strict types', () => {
    const { container: divContainer } = render(<Ellipsis as="div">{longText}</Ellipsis>);
    const { container: pContainer } = render(<Ellipsis as="p">{longText}</Ellipsis>);
    const { container: spanContainer } = render(<Ellipsis as="span">{longText}</Ellipsis>);

    expect(divContainer.firstChild?.nodeName).toBe('DIV');
    expect(pContainer.firstChild?.nodeName).toBe('P');
    expect(spanContainer.firstChild?.nodeName).toBe('SPAN');
  });

  it('renders toggle button outside the clamped element so it is not clipped', () => {
    const { container } = render(<Ellipsis expandable>{longText}</Ellipsis>);
    const textEl = container.firstChild as HTMLElement;
    const button = screen.getByRole('button', { name: 'Show more' });

    expect(textEl.contains(button)).toBe(false);
    expect(textEl.nextElementSibling).toBe(button);
  });

  it('toggles between expanded and collapsed states', () => {
    const { container } = render(
      <Ellipsis expandable maxLines={2}>
        {longText}
      </Ellipsis>
    );
    const button = screen.getByText('Show more');
    const element = container.firstChild as HTMLElement;

    expect(element.style.display).toBe('-webkit-box');

    fireEvent.click(button);
    expect(screen.getByText('Show less')).toBeInTheDocument();
    expect(element.style.display).toBe('');

    fireEvent.click(screen.getByText('Show less'));
    expect(screen.getByText('Show more')).toBeInTheDocument();
    expect(element.style.display).toBe('-webkit-box');
  });

  it('supports controlled expanded state and onExpandChange callback', () => {
    const onExpandChange = jest.fn();
    const { container, rerender } = render(
      <Ellipsis expandable expanded={false} onExpandChange={onExpandChange}>
        {longText}
      </Ellipsis>
    );

    const element = container.firstChild as HTMLElement;
    expect(element.style.display).toBe('-webkit-box');

    fireEvent.click(screen.getByText('Show more'));
    expect(onExpandChange).toHaveBeenCalledWith(true);
    // Still collapsed until parent updates controlled prop
    expect(element.style.display).toBe('-webkit-box');

    rerender(
      <Ellipsis expandable expanded={true} onExpandChange={onExpandChange}>
        {longText}
      </Ellipsis>
    );
    expect(element.style.display).toBe('');
    expect(screen.getByText('Show less')).toBeInTheDocument();
  });

  it('supports defaultExpanded, custom labels, and renderToggle', () => {
    const { container } = render(
      <Ellipsis
        expandable
        defaultExpanded
        expandText="Devamını oku"
        collapseText="Daha az"
      >
        {longText}
      </Ellipsis>
    );
    const element = container.firstChild as HTMLElement;
    expect(element.style.display).toBe('');
    expect(screen.getByText('Daha az')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Daha az'));
    expect(screen.getByText('Devamını oku')).toBeInTheDocument();

    render(
      <Ellipsis
        expandable
        renderToggle={({ expanded, toggle }) => (
          <button data-testid="custom-toggle" onClick={toggle}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      >
        {longText}
      </Ellipsis>
    );
    expect(screen.getByTestId('custom-toggle')).toHaveTextContent('Expand');
  });

  it('supports overflow detection, onTruncateChange, and tooltip', () => {
    const onTruncateChange = jest.fn();
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 90 });

    try {
      const { container } = render(
        <Ellipsis expandable tooltip onTruncateChange={onTruncateChange}>
          {longText}
        </Ellipsis>
      );
      const element = container.firstChild as HTMLElement;
      expect(onTruncateChange).toHaveBeenCalledWith(true);
      expect(element.getAttribute('title')).toBe(longText);
      expect(screen.getByText('Show more')).toBeInTheDocument();

      // Now simulate non-overflowing text
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 40 });
      render(<Ellipsis expandable>{'Short'}</Ellipsis>);
      expect(screen.getAllByRole('button', { name: 'Show more' })).toHaveLength(1);
    } finally {
      if (origScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      } else {
        delete (HTMLElement.prototype as any).scrollHeight;
      }
      if (origClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
      } else {
        delete (HTMLElement.prototype as any).clientHeight;
      }
    }
  });

  it('merges custom styles with clamp styles', () => {
    const customStyle = { color: 'red', fontSize: '16px' };
    const { container } = render(
      <Ellipsis style={customStyle} maxLines={2}>
        {longText}
      </Ellipsis>
    );
    const element = container.firstChild as HTMLElement;

    expect(element.style.color).toBe('red');
    expect(element.style.fontSize).toBe('16px');
    expect(element.style.display).toBe('-webkit-box');
  });

  it('forwards ref correctly', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(<Ellipsis ref={ref}>{longText}</Ellipsis>);

    expect(ref.current).toBeInstanceOf(HTMLDivElement);
  });

  it('has correct display name', () => {
    expect(Ellipsis.displayName).toBe('Ellipsis');
  });

  it('passes through other props', () => {
    const { container } = render(
      <Ellipsis data-testid="ellipsis" className="custom-class" id="test-id">
        {longText}
      </Ellipsis>
    );
    const element = container.firstChild as HTMLElement;

    expect(element.getAttribute('data-testid')).toBe('ellipsis');
    expect(element.getAttribute('class')).toBe('custom-class');
    expect(element.getAttribute('id')).toBe('test-id');
  });

  it('respects alwaysShowToggle even when text does not overflow', () => {
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 40 });

    try {
      render(
        <Ellipsis expandable alwaysShowToggle toggleClassName="my-toggle" toggleStyle={{ color: 'blue' }}>
          Short text
        </Ellipsis>
      );
      const btn = screen.getByRole('button', { name: 'Show more' });
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveClass('my-toggle');
      expect(btn).toHaveStyle({ color: 'rgb(0, 0, 255)' });
    } finally {
      if (origScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      } else {
        delete (HTMLElement.prototype as any).scrollHeight;
      }
      if (origClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
      } else {
        delete (HTMLElement.prototype as any).clientHeight;
      }
    }
  });

  it('updates truncation and toggle visibility on dynamic text and ResizeObserver updates', () => {
    const onTruncateChange = jest.fn();
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    const origRO = (globalThis as any).ResizeObserver;

    let roCallback: (() => void) | null = null;
    (globalThis as any).ResizeObserver = class {
      constructor(cb: () => void) {
        roCallback = cb;
      }
      observe() {}
      disconnect() {}
    };

    let currentScrollHeight = 100;
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => currentScrollHeight
    });

    try {
      const { rerender } = render(
        <Ellipsis expandable onTruncateChange={onTruncateChange}>
          {longText}
        </Ellipsis>
      );

      expect(onTruncateChange).toHaveBeenLastCalledWith(true);
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();

      // Dynamic text length shrinks -> no longer truncated
      currentScrollHeight = 36;
      rerender(
        <Ellipsis expandable onTruncateChange={onTruncateChange}>
          Short
        </Ellipsis>
      );
      expect(onTruncateChange).toHaveBeenLastCalledWith(false);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();

      // Container narrows via ResizeObserver -> becomes truncated again
      currentScrollHeight = 80;
      act(() => {
        roCallback?.();
      });
      expect(onTruncateChange).toHaveBeenLastCalledWith(true);
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
    } finally {
      (globalThis as any).ResizeObserver = origRO;
      if (origScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      } else {
        delete (HTMLElement.prototype as any).scrollHeight;
      }
      if (origClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
      } else {
        delete (HTMLElement.prototype as any).clientHeight;
      }
    }
  });

  it('extracts nested element tooltip text, hides auto-tooltip when expanded, and handles empty children', () => {
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 90 });

    try {
      const { container, rerender } = render(
        <Ellipsis expandable tooltip maxLines={0}>
          <span>Hello </span>
          <strong>world</strong>
        </Ellipsis>
      );
      const element = container.firstChild as HTMLElement;
      expect(element.getAttribute('title')).toBe('Hello world');
      expect((element.style as any).webkitLineClamp || element.style.getPropertyValue('-webkit-line-clamp')).toBe('1');

      fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
      expect(element.getAttribute('title')).toBeNull();

      rerender(
        <Ellipsis expandable tooltip="Custom tooltip" title="Explicit title">
          {longText}
        </Ellipsis>
      );
      expect(element.getAttribute('title')).toBe('Explicit title');

      rerender(<Ellipsis expandable>{''}</Ellipsis>);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    } finally {
      if (origScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      } else {
        delete (HTMLElement.prototype as any).scrollHeight;
      }
      if (origClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
      } else {
        delete (HTMLElement.prototype as any).clientHeight;
      }
    }
  });
});
