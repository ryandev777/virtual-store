import { calculateOrderTotal } from './order-total.calculator';

describe('calculateOrderTotal', () => {
  it('sums unit price times quantity of every line', () => {
    expect(
      calculateOrderTotal([
        { unitPriceCents: 1999, quantity: 3 },
        { unitPriceCents: 34990, quantity: 1 },
        { unitPriceCents: 5, quantity: 2 },
      ]),
    ).toBe(5997 + 34990 + 10);
  });

  it('returns zero for no lines', () => {
    expect(calculateOrderTotal([])).toBe(0);
  });

  it('keeps exact integer cents where decimal math would drift', () => {
    const total = calculateOrderTotal([
      { unitPriceCents: 10, quantity: 1 },
      { unitPriceCents: 20, quantity: 1 },
    ]);

    expect(total).toBe(30);
    expect(0.1 + 0.2).not.toBe(0.3);
  });
});
