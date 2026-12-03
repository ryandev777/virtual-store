import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class ActivePaymentExistsException extends ApiException {
  constructor(orderId: string) {
    super(
      `O pedido ${orderId} já possui um pagamento ativo (pending ou approved). Uma nova tentativa só é permitida depois que o pagamento anterior falhar, for recusado ou expirar.`,
      HttpStatus.CONFLICT,
    );
  }
}
