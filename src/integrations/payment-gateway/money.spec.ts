import { centsToDecimal, decimalToCents } from './money';

describe('money conversion', () => {
  describe('centsToDecimal', () => {
    it.each([
      [17970, 179.7],
      [1999, 19.99],
      [1, 0.01],
      [0, 0],
    ])('%i cents -> %d', (cents, decimal) => {
      expect(centsToDecimal(cents)).toBe(decimal);
    });

    it.each([10.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
      'rejects %d, which is not a safe integer',
      (cents) => {
        expect(() => centsToDecimal(cents)).toThrow(RangeError);
      },
    );
  });

  describe('decimalToCents', () => {
    it.each([
      [179.7, 17970],
      [19.99, 1999],
      [0.1 + 0.2, 30],
      [0, 0],
    ])('%d -> %i cents', (decimal, cents) => {
      expect(decimalToCents(decimal)).toBe(cents);
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY])('rejects %d', (amount) => {
      expect(() => decimalToCents(amount)).toThrow(RangeError);
    });

    it('round-trips every price up to R$ 1.000,00', () => {
      for (let cents = 0; cents <= 100_000; cents += 1) {
        expect(decimalToCents(centsToDecimal(cents))).toBe(cents);
      }
    });
  });
});
