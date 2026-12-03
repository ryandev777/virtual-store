import { HttpStatus } from '@nestjs/common';
import { InvalidPaymentTransitionException } from '../exceptions/invalid-payment-transition.exception';
import { PaymentStatus } from '../models/payment-status.enum';
import {
  allowedTransitionsFrom,
  assertCanTransition,
  canTransition,
} from './payment-state-machine';

const EXPECTED_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  [PaymentStatus.Pending]: [
    PaymentStatus.Approved,
    PaymentStatus.Declined,
    PaymentStatus.Failed,
    PaymentStatus.Canceled,
    PaymentStatus.Expired,
  ],
  [PaymentStatus.Approved]: [PaymentStatus.Refunded],
  [PaymentStatus.Failed]: [PaymentStatus.Pending],
  [PaymentStatus.Declined]: [],
  [PaymentStatus.Canceled]: [],
  [PaymentStatus.Refunded]: [],
  [PaymentStatus.Expired]: [],
};

const ALL_STATUSES = Object.values(PaymentStatus);

const ALL_PAIRS = ALL_STATUSES.flatMap((from) =>
  ALL_STATUSES.map((to) => ({
    from,
    to,
    allowed: EXPECTED_TRANSITIONS[from].includes(to),
  })),
);

describe('payment state machine', () => {
  it.each(ALL_PAIRS)(
    '$from -> $to is allowed: $allowed',
    ({ from, to, allowed }) => {
      expect(canTransition(from, to)).toBe(allowed);
    },
  );

  it.each([
    PaymentStatus.Declined,
    PaymentStatus.Canceled,
    PaymentStatus.Refunded,
    PaymentStatus.Expired,
  ])('%s is a final state', (status) => {
    expect(allowedTransitionsFrom(status)).toHaveLength(0);
  });

  it('never allows a status to transition to itself', () => {
    for (const status of ALL_STATUSES) {
      expect(canTransition(status, status)).toBe(false);
    }
  });

  it('accepts a valid transition without throwing', () => {
    expect(() =>
      assertCanTransition(PaymentStatus.Pending, PaymentStatus.Approved),
    ).not.toThrow();
  });

  it('rejects an invalid transition with 409 and the allowed options', () => {
    const attempt = (): void =>
      assertCanTransition(PaymentStatus.Approved, PaymentStatus.Canceled);

    expect(attempt).toThrow(InvalidPaymentTransitionException);
    try {
      attempt();
    } catch (error) {
      const exception = error as InvalidPaymentTransitionException;
      expect(exception.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(exception.message).toBe(
        "Não é possível alterar o pagamento de 'approved' para 'canceled'. Transições permitidas a partir de 'approved': refunded.",
      );
    }
  });

  it('explains when the current status is final', () => {
    expect(() =>
      assertCanTransition(PaymentStatus.Refunded, PaymentStatus.Approved),
    ).toThrow("'refunded' é um estado final.");
  });
});
