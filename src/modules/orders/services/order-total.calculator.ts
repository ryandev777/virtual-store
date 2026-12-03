export const MAX_ORDER_TOTAL_CENTS = 100_000_000;

export interface PricedLine {
  unitPriceCents: number;
  quantity: number;
}

export function calculateOrderTotal(lines: PricedLine[]): number {
  return lines.reduce(
    (total, line) => total + line.unitPriceCents * line.quantity,
    0,
  );
}
