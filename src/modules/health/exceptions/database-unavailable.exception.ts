import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class DatabaseUnavailableException extends ApiException {
  constructor() {
    super(
      'O banco de dados está indisponível no momento.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}
