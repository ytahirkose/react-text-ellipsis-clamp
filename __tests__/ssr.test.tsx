/**
 * @jest-environment node
 */
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Ellipsis } from '../src/index';

describe('server rendering (no DOM)', () => {
  it('renders the CSS clamp, full text and toggle without touching window/document', () => {
    expect(typeof window).toBe('undefined');
    const html = renderToString(
      <Ellipsis as="p" maxLines={3} expandable tooltip>
        Server rendered paragraph
      </Ellipsis>
    );
    expect(html).toContain('<p');
    expect(html).toContain('-webkit-line-clamp:3');
    expect(html).toContain('Server rendered paragraph');
    // Before the first client measurement the toggle is rendered so truncated content is never
    // stranded without a way to expand it.
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls=');
  });

  it('renders JS modes as the untruncated plain string on the server', () => {
    const html = renderToString(
      <Ellipsis mode="middle" maxLines={1}>
        quarterly-report-final.pdf
      </Ellipsis>
    );
    expect(html).toContain('quarterly-report-final.pdf');
    expect(html).not.toContain('data-ellipsis-full-text');
  });
});
