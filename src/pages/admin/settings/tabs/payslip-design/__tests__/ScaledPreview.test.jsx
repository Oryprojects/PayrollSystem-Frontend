import { render } from '@testing-library/react';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import ScaledPreview from '../ScaledPreview';

// Payslip Review preview: the A4 paper is scaled with transform-origin top-left,
// which used to leave ALL the spare container width on the right — the payslip
// looked shifted left. The fix centers it via a computed `left` offset.
describe('ScaledPreview centering', () => {
  const CONTAINER_W = 700;  // px — narrower than the 794px A4 paper
  const PAPER_H     = 1123; // px — unscaled A4 height

  let origClientWidth, origOffsetHeight;

  beforeAll(() => {
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    origOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true, get() { return CONTAINER_W; },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true, get() { return PAPER_H; },
    });
  });

  afterAll(() => {
    if (origClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', origClientWidth);
    else delete HTMLElement.prototype.clientWidth;
    if (origOffsetHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', origOffsetHeight);
    else delete HTMLElement.prototype.offsetHeight;
  });

  it('offsets the scaled paper so the spare width is split evenly (not all on the right)', () => {
    const { container } = render(
      <ScaledPreview
        data={{ earningRows: [], deductionRows: [], employeeInfo: {} }}
        company={{ name: 'OryFolks Pvt. Ltd.' }}
      />
    );

    const inner = container.querySelector('div[style*="scale"]');
    expect(inner).toBeTruthy();

    // Same math as the component: s = (700-24)/794, leftPad = (700 - 794*s)/2 = 12
    const s = Math.min(1, Math.max(0.28, (CONTAINER_W - 24) / 794));
    const expectedLeft = Math.max(0, Math.round((CONTAINER_W - 794 * s) / 2));
    expect(expectedLeft).toBeGreaterThan(0); // sanity: this scenario has spare width
    expect(inner.style.left).toBe(`${expectedLeft}px`);
    expect(inner.style.transform).toContain(`scale(${s})`);
  });
});
