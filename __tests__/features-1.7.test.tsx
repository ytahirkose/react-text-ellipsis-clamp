import React, { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis, type EllipsisProps, type EllipsisToggleRenderProps } from '../src/index';

type Restore = () => void;

function mockOverflow(scrollHeight: number): Restore {
  const originals = (['clientHeight', 'scrollHeight'] as const).map(
    (key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const
  );
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 40 });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    value: scrollHeight
  });
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    }
  };
}

const text = 'A long assistant answer that certainly needs more than two lines of space.';

describe('1.7.0 features', () => {
  describe('renderToggle toggleProps', () => {
    it('wires aria-expanded / aria-controls / onClick for a custom sibling toggle', () => {
      const restore = mockOverflow(120);
      try {
        const onExpandChange = jest.fn();
        render(
          <Ellipsis
            id="answer"
            expandable
            onExpandChange={onExpandChange}
            renderToggle={({ toggleProps, expanded }) => (
              <button {...toggleProps} className="link">
                {expanded ? 'Less' : 'More'}
              </button>
            )}
          >
            {text}
          </Ellipsis>
        );
        const button = screen.getByRole('button', { name: 'More' });
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).toHaveAttribute('aria-controls', 'answer');
        fireEvent.click(button);
        expect(onExpandChange).toHaveBeenCalledWith(true);
        expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
      } finally {
        restore();
      }
    });

    it('omits aria-controls for inline custom toggles (the toggle lives inside the text)', () => {
      let received: EllipsisToggleRenderProps | undefined;
      render(
        <Ellipsis
          expandable
          inlineToggle
          alwaysShowToggle
          renderToggle={(props) => {
            received = props;
            return <button {...props.toggleProps}>More</button>;
          }}
        >
          {text}
        </Ellipsis>
      );
      expect(received?.toggleProps['aria-controls']).toBeUndefined();
      expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'false');
    });
  });

  describe('data-truncated attribute', () => {
    it('is present only while the content is clamped and overflowing', () => {
      const restore = mockOverflow(120);
      try {
        const { container } = render(<Ellipsis expandable>{text}</Ellipsis>);
        const el = container.firstChild as HTMLElement;
        expect(el).toHaveAttribute('data-truncated', 'true');
        fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
        expect(el).not.toHaveAttribute('data-truncated');
      } finally {
        restore();
      }
    });

    it('is absent when the text fits and can be overridden by the caller', () => {
      const restore = mockOverflow(40);
      try {
        const { container, rerender } = render(<Ellipsis onTruncateChange={() => {}}>short</Ellipsis>);
        expect(container.firstChild).not.toHaveAttribute('data-truncated');
        rerender(
          <Ellipsis onTruncateChange={() => {}} data-truncated="custom">
            short
          </Ellipsis>
        );
        expect(container.firstChild).toHaveAttribute('data-truncated', 'custom');
      } finally {
        restore();
      }
    });
  });

  it('keeps polymorphic props and refs strictly typed (compile-time checks via ts-jest)', () => {
    function Typed() {
      const pRef = useRef<HTMLParagraphElement>(null);
      return (
        <>
          <Ellipsis as="p" ref={pRef} onClick={(event) => event.currentTarget.tagName}>
            x
          </Ellipsis>
          <Ellipsis as="a" href="/docs">
            docs
          </Ellipsis>
          {/* @ts-expect-error `href` is not a valid <div> attribute */}
          <Ellipsis href="/docs">x</Ellipsis>
          {/* @ts-expect-error unknown mode */}
          <Ellipsis mode="center">x</Ellipsis>
        </>
      );
    }
    const props: EllipsisProps<'p'> = { as: 'p', maxLines: 3, streaming: false };
    expect(props.maxLines).toBe(3);
    const { container } = render(<Typed />);
    expect(container.querySelector('p')).not.toBeNull();
    expect(container.querySelector('a[href="/docs"]')).not.toBeNull();
  });
});
