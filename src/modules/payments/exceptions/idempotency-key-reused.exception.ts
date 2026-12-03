import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class IdempotencyKeyReusedException extends ApiException {
  constructor() {
    super(
      'A Idempotency-Key informada já foi usada em uma requisição com outros dados. Gere uma nova chave para um novo pagamento.',
      HttpStatus.CONFLICT,
    );
  }
}
