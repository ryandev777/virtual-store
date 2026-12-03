import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export class ProductNotFoundException extends ApiException {
  constructor(productId: string) {
    super(`Produto ${productId} não encontrado.`, HttpStatus.NOT_FOUND);
  }
}
