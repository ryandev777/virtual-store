import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';
import { PaymentStatus } from '../models/payment-status.enum';

export class InvalidPaymentTransitionException extends ApiException {
  constructor(
    from: PaymentStatus,
    to: PaymentStatus,
    allowed: readonly PaymentStatus[],
  ) {
    const allowedDescription =
      allowed.length > 0
        ? `Transições permitidas a partir de '${from}': ${allowed.join(', ')}.`
        : `'${from}' é um estado final.`;
    super(
      `Não é possível alterar o pagamento de '${from}' para '${to}'. ${allowedDescription}`,
      HttpStatus.CONFLICT,
    );
  }
}
