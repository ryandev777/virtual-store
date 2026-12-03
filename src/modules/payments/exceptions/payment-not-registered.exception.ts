import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class PaymentNotRegisteredException extends ApiException {
  constructor(paymentId: string) {
    super(
      `O pagamento ${paymentId} ainda não foi registrado no gateway. Aguarde a conclusão do processamento.`,
      HttpStatus.CONFLICT,
    );
  }
}
