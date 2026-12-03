const CENTS_PER_UNIT = 100;

export function centsToDecimal(cents: number): number {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Amount in cents must be an integer: ${cents}`);
  }
  return cents / CENTS_PER_UNIT;
}

export function decimalToCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`Amount must be a finite number: ${amount}`);
  }
  return Math.round(amount * CENTS_PER_UNIT);
}
