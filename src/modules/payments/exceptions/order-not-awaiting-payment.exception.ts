import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';
import { OrderStatus } from '../../orders/models/order-status.enum';

export class OrderNotAwaitingPaymentException extends ApiException {
  constructor(orderId: string, status: OrderStatus) {
    super(
      `O pedido ${orderId} está com status '${status}' e não aceita novos pagamentos.`,
      HttpStatus.CONFLICT,
    );
  }
}
