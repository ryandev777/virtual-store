import { HttpStatus, Injectable, ParseUUIDPipe } from '@nestjs/common';
import { ApiException } from '../exceptions/api.exception';

@Injectable()
export class ParseUuidPipe extends ParseUUIDPipe {
  constructor() {
    super({
      exceptionFactory: () =>
        new ApiException(
          'O identificador informado deve ser um UUID válido.',
          HttpStatus.BAD_REQUEST,
        ),
    });
  }
}
