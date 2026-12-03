import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class SimulationNotAllowedException extends ApiException {
  constructor() {
    super(
      "O campo 'simulateStatus' só é aceito fora do ambiente de produção.",
      HttpStatus.BAD_REQUEST,
    );
  }
}
