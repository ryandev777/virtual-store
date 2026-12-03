import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class InvalidDateRangeException extends ApiException {
  constructor() {
    super(
      "O campo 'createdFrom' deve ser anterior ou igual ao campo 'createdTo'.",
      HttpStatus.BAD_REQUEST,
    );
  }
}
