import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class PaymentNotFoundException extends ApiException {
  constructor(paymentId: string) {
    super(`Pagamento ${paymentId} não encontrado.`, HttpStatus.NOT_FOUND);
  }
}
