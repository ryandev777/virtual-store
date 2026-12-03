import { InvalidPaymentTransitionException } from '../exceptions/invalid-payment-transition.exception';
import { PaymentStatus } from '../models/payment-status.enum';

const ALLOWED_TRANSITIONS: Readonly<
  Record<PaymentStatus, readonly PaymentStatus[]>
> = {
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

export function allowedTransitionsFrom(
  status: PaymentStatus,
): readonly PaymentStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertCanTransition(
  from: PaymentStatus,
  to: PaymentStatus,
): void {
  if (!canTransition(from, to)) {
    throw new InvalidPaymentTransitionException(
      from,
      to,
      allowedTransitionsFrom(from),
    );
  }
}
