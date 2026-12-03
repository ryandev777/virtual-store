import { Injectable } from '@nestjs/common';
import { EntityManager, MoreThanOrEqual } from 'typeorm';
import { PaymentStatus } from '../../payments/models/payment-status.enum';
import { Product } from '../../products/models/product.entity';
import { ItemsUnavailableException } from '../exceptions/items-unavailable.exception';
import { OrderItem } from '../models/order-item.entity';
import { OrderStatus } from '../models/order-status.enum';
import { Order } from '../models/order.entity';

const ORDER_STATUS_BY_PAYMENT_STATUS: Partial<
  Record<PaymentStatus, OrderStatus>
> = {
  [PaymentStatus.Approved]: OrderStatus.Paid,
  [PaymentStatus.Canceled]: OrderStatus.Canceled,
  [PaymentStatus.Refunded]: OrderStatus.Refunded,
};

@Injectable()
export class OrderPaymentSyncService {
  async applyPaymentStatus(
    manager: EntityManager,
    orderId: string,
    paymentStatus: PaymentStatus,
  ): Promise<void> {
    const orderStatus = ORDER_STATUS_BY_PAYMENT_STATUS[paymentStatus];
    if (!orderStatus) {
      return;
    }
    if (paymentStatus === PaymentStatus.Approved) {
      await this.withdrawStock(manager, orderId);
    }
    if (paymentStatus === PaymentStatus.Refunded) {
      await this.restoreStock(manager, orderId);
    }
    await manager.update(Order, { id: orderId }, { status: orderStatus });
  }

  private async withdrawStock(
    manager: EntityManager,
    orderId: string,
  ): Promise<void> {
    for (const item of await this.findItems(manager, orderId)) {
      const result = await manager.decrement(
        Product,
        { id: item.productId, stock: MoreThanOrEqual(item.quantity) },
        'stock',
        item.quantity,
      );
      if (result.affected !== 1) {
        throw new ItemsUnavailableException([
          `Estoque insuficiente para '${item.product.name}' no momento da aprovação do pagamento.`,
        ]);
      }
    }
  }

  private async restoreStock(
    manager: EntityManager,
    orderId: string,
  ): Promise<void> {
    for (const item of await this.findItems(manager, orderId)) {
      await manager.increment(
        Product,
        { id: item.productId },
        'stock',
        item.quantity,
      );
    }
  }

  private findItems(
    manager: EntityManager,
    orderId: string,
  ): Promise<OrderItem[]> {
    return manager.find(OrderItem, {
      where: { orderId },
      relations: { product: true },
      order: { productId: 'ASC' },
    });
  }
}
