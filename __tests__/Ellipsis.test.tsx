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

  describe('mode="middle"', () => {
    it('binary-searches middle truncation preserving prefix + ellipsis + suffix and respects middleRatio', () => {
      const filename = 'quarterly-financial-report-q4-2026-audited-final-signed.pdf';
      const onTruncateChange = jest.fn();

      const origScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
      const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
      const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
      const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

      let boxWidth = 240; // ~30 chars at 8px/char
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => boxWidth
      });
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get() {
          return (this.textContent?.length ?? 0) * 8;
        }
      });

      try {
        const { container, rerender } = render(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.55} onTruncateChange={onTruncateChange}>
            {filename}
          </Ellipsis>
        );
        const el = container.firstChild as HTMLElement;
        const rendered = el.textContent || '';

        expect(rendered).toContain('...');
        expect(rendered.startsWith('quarterly-')).toBe(true);
        expect(rendered.endsWith('-signed.pdf')).toBe(true);
        expect(rendered.length).toBeLessThanOrEqual(30);
        expect(onTruncateChange).toHaveBeenLastCalledWith(true);

        // Verify clamped extreme middleRatio (0.95 -> clamped to 0.9: heavy prefix, tiny suffix)
        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.95} onTruncateChange={onTruncateChange}>
            {filename}
          </Ellipsis>
        );
        const skewed = el.textContent || '';
        const [prefixPart, suffixPart] = skewed.split('...');
        expect(prefixPart.length).toBeGreaterThan(suffixPart.length * 4);

        // Fits without truncation when container widens or text is short
        boxWidth = 800;
        rerender(
          <Ellipsis mode="middle" maxLines={1} onTruncateChange={onTruncateChange}>
            {filename}
          </Ellipsis>
        );
        expect(el.textContent).toBe(filename);
        expect(onTruncateChange).toHaveBeenLastCalledWith(false);
      } finally {
        if (origScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', origScrollWidth);
        else delete (HTMLElement.prototype as any).scrollWidth;
        if (origClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', origClientWidth);
        else delete (HTMLElement.prototype as any).clientWidth;
        if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
        else delete (HTMLElement.prototype as any).scrollHeight;
        if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
        else delete (HTMLElement.prototype as any).clientHeight;
      }
    });

    it('clamps out-of-bounds middleRatio (0 -> 0.1, 1.5 -> 0.9, NaN -> 0.55) and leaves short strings untouched', () => {
      const longToken = '0123456789abcdefghij0123456789ABCDEFGHIJ0123456789klmnopqrst';
      const unicodeFile = 'şğüöçı-çalışma-raporu-bölüm-bir-iki-üç-dört-2026-özet.pdf';
      const onTruncateChange = jest.fn();

      const origScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
      const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
      const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
      const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 240 }); // 30 chars @ 8px
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get() {
          return (this.textContent?.length ?? 0) * 8;
        }
      });

      try {
        const { container, rerender } = render(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        const el = container.firstChild as HTMLElement;
        const atZero = el.textContent || '';

        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.1} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        const atMin = el.textContent || '';
        expect(atZero).toBe(atMin);
        const [minPrefix, minSuffix] = atZero.split('...');
        expect(minPrefix.length).toBeGreaterThanOrEqual(2);
        expect(minSuffix.length).toBeGreaterThan(minPrefix.length * 4);
        expect(onTruncateChange).toHaveBeenLastCalledWith(true);

        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={1.5} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        const atOverOne = el.textContent || '';

        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.9} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        const atMax = el.textContent || '';
        expect(atOverOne).toBe(atMax);
        const [maxPrefix, maxSuffix] = atOverOne.split('...');
        expect(maxSuffix.length).toBeGreaterThanOrEqual(2);
        expect(maxPrefix.length).toBeGreaterThan(maxSuffix.length * 4);

        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={Number.NaN} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        const atNaN = el.textContent || '';
        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.55} onTruncateChange={onTruncateChange}>
            {longToken}
          </Ellipsis>
        );
        expect(atNaN).toBe(el.textContent);

        // Long Unicode string truncates cleanly within width budget
        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0.55} onTruncateChange={onTruncateChange}>
            {unicodeFile}
          </Ellipsis>
        );
        expect(el.textContent).toContain('...');
        expect(el.textContent?.startsWith('şğüöçı')).toBe(true);
        expect(el.textContent?.endsWith('özet.pdf')).toBe(true);
        expect((el.textContent || '').length).toBeLessThanOrEqual(30);
        expect(onTruncateChange).toHaveBeenLastCalledWith(true);

        // Short strings (ASCII & Unicode) are a no-op even with extreme middleRatio
        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={0} onTruncateChange={onTruncateChange}>
            short.pdf
          </Ellipsis>
        );
        expect(el.textContent).toBe('short.pdf');
        expect(onTruncateChange).toHaveBeenLastCalledWith(false);

        rerender(
          <Ellipsis mode="middle" maxLines={1} middleRatio={1.5} onTruncateChange={onTruncateChange}>
            çğşıöü-özet.pdf
          </Ellipsis>
        );
        expect(el.textContent).toBe('çğşıöü-özet.pdf');
        expect(onTruncateChange).toHaveBeenLastCalledWith(false);
      } finally {
        if (origScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', origScrollWidth);
        else delete (HTMLElement.prototype as any).scrollWidth;
        if (origClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', origClientWidth);
        else delete (HTMLElement.prototype as any).clientWidth;
        if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
        else delete (HTMLElement.prototype as any).scrollHeight;
        if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
        else delete (HTMLElement.prototype as any).clientHeight;
      }
    });
  });

  describe('inlineToggle', () => {
    it('renders toggle button inside container, reserves toggle width during binary search, and toggles expand/collapse', () => {
      const copy =
        'Design systems work best when every primitive handles edge cases cleanly and predictably.';

      const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
      const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

      // Simulate max capacity of 42 characters fitting in clientHeight = 40
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
        configurable: true,
        get() {
          return (this.textContent?.length ?? 0) > 42 ? 80 : 40;
        }
      });

      try {
        const { container } = render(
          <Ellipsis expandable inlineToggle maxLines={2}>
            {copy}
          </Ellipsis>
        );

        const el = container.firstChild as HTMLElement;
        const button = screen.getByRole('button', { name: 'Show more' });

        // Inline toggle lives INSIDE the container element
        expect(el.contains(button)).toBe(true);
        expect(button.style.display).toBe('inline');
        // Total rendered text including "... Show more" fits inside 42 chars budget
        expect((el.textContent || '').length).toBeLessThanOrEqual(42);
        expect(el.textContent).toContain('... Show more');

        // Expand shows full original text + "Show less" inline
        fireEvent.click(button);
        expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument();
        expect(el.textContent).toContain(copy);
        expect(el.contains(screen.getByRole('button', { name: 'Show less' }))).toBe(true);

        // Collapse returns to truncated inline state
        fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
        expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
        expect((el.textContent || '').length).toBeLessThanOrEqual(42);
      } finally {
        if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
        else delete (HTMLElement.prototype as any).scrollHeight;
        if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
        else delete (HTMLElement.prototype as any).clientHeight;
      }
    });

    it('combines mode="middle" with inlineToggle and custom ellipsisText', () => {
      const url = 'https://cdn.example.com/releases/2026/12/artifacts/build-manifest-v1.3.0-final.json';
      const origScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
      const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
      const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
      const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 20 });
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 320 }); // 40 chars @ 8px
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get() {
          return (this.textContent?.length ?? 0) * 8;
        }
      });

      try {
        const { container } = render(
          <Ellipsis mode="middle" maxLines={1} ellipsisText="…" expandable inlineToggle expandText="More">
            {url}
          </Ellipsis>
        );
        const el = container.firstChild as HTMLElement;
        const btn = screen.getByRole('button', { name: 'More' });
        expect(el.contains(btn)).toBe(true);
        expect(el.textContent).toContain('…');
        expect(el.textContent).toContain('final.json');
        expect((el.textContent || '').length).toBeLessThanOrEqual(40);
      } finally {
        if (origScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', origScrollWidth);
        else delete (HTMLElement.prototype as any).scrollWidth;
        if (origClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', origClientWidth);
        else delete (HTMLElement.prototype as any).clientWidth;
        if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
        else delete (HTMLElement.prototype as any).scrollHeight;
        if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
        else delete (HTMLElement.prototype as any).clientHeight;
      }
    });

    it('supports controlled expanded prop with inlineToggle without mutating internal state unexpectedly', () => {
      const copy =
        'Controlled inline toggle content should notify parent without mutating internal state.';
      const onExpandChange = jest.fn();

      const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
      const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
        configurable: true,
        get() {
          return (this.textContent?.length ?? 0) > 42 ? 80 : 40;
        }
      });

      try {
        const { container, rerender } = render(
          <Ellipsis
            expandable
            inlineToggle
            maxLines={2}
            expanded={false}
            onExpandChange={onExpandChange}
            tooltip
          >
            {copy}
          </Ellipsis>
        );

        const el = container.firstChild as HTMLElement;
        const showMoreBtn = screen.getByRole('button', { name: 'Show more' });
        expect(el.contains(showMoreBtn)).toBe(true);
        expect(showMoreBtn).toHaveAttribute('aria-expanded', 'false');
        expect((el.textContent || '').length).toBeLessThanOrEqual(42);
        expect(el.textContent).toContain('... Show more');
        expect(el.getAttribute('title')).toBe(copy);

        // Clicking inline toggle while controlled at false fires onExpandChange(true) without flipping internal state
        fireEvent.click(showMoreBtn);
        fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
        expect(onExpandChange).toHaveBeenCalledTimes(2);
        expect(onExpandChange).toHaveBeenNthCalledWith(1, true);
        expect(onExpandChange).toHaveBeenNthCalledWith(2, true);
        expect(screen.queryByRole('button', { name: 'Show less' })).not.toBeInTheDocument();
        expect((el.textContent || '').length).toBeLessThanOrEqual(42);
        expect(el.textContent).not.toContain(copy);

        // Parent updates controlled prop to true -> expands inline cleanly
        rerender(
          <Ellipsis
            expandable
            inlineToggle
            maxLines={2}
            expanded={true}
            onExpandChange={onExpandChange}
            tooltip
          >
            {copy}
          </Ellipsis>
        );

        const showLessBtn = screen.getByRole('button', { name: 'Show less' });
        expect(el.contains(showLessBtn)).toBe(true);
        expect(showLessBtn).toHaveAttribute('aria-expanded', 'true');
        expect(el.textContent).toContain(copy);
        expect(el.getAttribute('title')).toBeNull();

        // Clicking inline toggle while controlled at true fires onExpandChange(false) without collapsing internally
        fireEvent.click(showLessBtn);
        fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
        expect(onExpandChange).toHaveBeenCalledTimes(4);
        expect(onExpandChange).toHaveBeenNthCalledWith(3, false);
        expect(onExpandChange).toHaveBeenNthCalledWith(4, false);
        expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
        expect(el.textContent).toContain(copy);

        // Parent updates controlled prop back to false -> re-truncates inline
        rerender(
          <Ellipsis
            expandable
            inlineToggle
            maxLines={2}
            expanded={false}
            onExpandChange={onExpandChange}
            tooltip
          >
            {copy}
          </Ellipsis>
        );
        expect(screen.getByRole('button', { name: 'Show more' })).toHaveAttribute('aria-expanded', 'false');
        expect((el.textContent || '').length).toBeLessThanOrEqual(42);
        expect(el.textContent).toContain('... Show more');
      } finally {
        if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
        else delete (HTMLElement.prototype as any).scrollHeight;
        if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight);
        else delete (HTMLElement.prototype as any).clientHeight;
      }
    });
  });
});
