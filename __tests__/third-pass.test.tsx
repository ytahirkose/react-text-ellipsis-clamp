import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Ellipsis } from '../src/Ellipsis';

describe('1.8.1 regressions', () => {
  it('JS modes do not crash on host nodes without getClientRects (test renderers, DOM shims)', () => {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'getClientRects');
    // A zero-size node whose host has no getClientRects (react-test-renderer node mocks, minimal shims).
    delete (Element.prototype as { getClientRects?: unknown }).getClientRects;
    try {
      expect(() =>
        render(
          <Ellipsis mode="middle" maxLines={1}>
            quarterly-report-final.pdf
          </Ellipsis>
        )
      ).not.toThrow();
      expect(screen.getByText('quarterly-report-final.pdf')).toBeInTheDocument();
    } finally {
      if (descriptor) Object.defineProperty(Element.prototype, 'getClientRects', descriptor);
    }
  });
});
