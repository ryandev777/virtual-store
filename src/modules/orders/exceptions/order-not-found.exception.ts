import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class OrderNotFoundException extends ApiException {
  constructor(orderId: string) {
    super(`Pedido ${orderId} não encontrado.`, HttpStatus.NOT_FOUND);
  }
}
