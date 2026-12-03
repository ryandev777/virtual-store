import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class WebhookPaymentNotFoundException extends ApiException {
  constructor(externalId: string) {
    super(
      `Nenhum pagamento com o identificador do gateway ${externalId} foi encontrado.`,
      HttpStatus.NOT_FOUND,
    );
  }
}
