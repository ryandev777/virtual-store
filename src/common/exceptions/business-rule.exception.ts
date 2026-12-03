import { HttpStatus } from '@nestjs/common';
import { ApiException } from './api.exception';

export class BusinessRuleException extends ApiException {
  constructor(details: string | string[]) {
    super(details, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}
