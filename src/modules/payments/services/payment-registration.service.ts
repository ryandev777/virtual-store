import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { isUniqueViolation } from '../../../database/postgres-errors';
import { OrderNotFoundException } from '../../orders/exceptions/order-not-found.exception';
import { OrderItem } from '../../orders/models/order-item.entity';
import { OrderStatus } from '../../orders/models/order-status.enum';
import { Order } from '../../orders/models/order.entity';
import { resolveAvailableItems } from '../../orders/services/item-availability';
import { ActivePaymentExistsException } from '../exceptions/active-payment-exists.exception';
import { OrderNotAwaitingPaymentException } from '../exceptions/order-not-awaiting-payment.exception';
import { PaymentEventSource } from '../models/payment-event-source.enum';
import { PaymentMethod } from '../models/payment-method.enum';
import { PaymentStatus } from '../models/payment-status.enum';
import {
  ACTIVE_PAYMENT_STATUSES,
  ONE_ACTIVE_PAYMENT_PER_ORDER_INDEX,
  Payment,
} from '../models/payment.entity';
import { assertCanTransition } from './payment-state-machine';
import { PaymentTransitionService } from './payment-transition.service';

export interface PaymentRegistration {
  orderId: string;
  method: PaymentMethod;
  idempotencyKey: string;
  requestHash: string;
}

export interface RegistrationResult {
  payment: Payment;
  alreadyRegistered: boolean;
}

const PAYMENT_CURRENCY = 'BRL';

@Injectable()
export class PaymentRegistrationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transitions: PaymentTransitionService,
  ) {}

  async register(
    registration: PaymentRegistration,
  ): Promise<RegistrationResult> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const order = await this.lockOrder(manager, registration.orderId);
        const existing = await manager.findOneBy(Payment, {
          idempotencyKey: registration.idempotencyKey,
        });
        if (existing) {
          return { payment: existing, alreadyRegistered: true };
        }
        await this.assertPayable(manager, order);
        return {
          payment: await this.createPendingPayment(
            manager,
            order,
            registration,
          ),
          alreadyRegistered: false,
        };
      });
    } catch (error) {
      throw this.translateActivePaymentViolation(error, registration.orderId);
    }
  }

  reopenForRetry(paymentId: string): Promise<Payment> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await this.transitions.lockPayment(manager, paymentId);
      assertCanTransition(payment.status, PaymentStatus.Pending);
      await this.assertPayable(
        manager,
        await this.lockOrder(manager, payment.orderId),
      );
      try {
        return await this.transitions.changeStatus(manager, payment, {
          toStatus: PaymentStatus.Pending,
          source: PaymentEventSource.Api,
          payload: { action: 'retry' },
        });
      } catch (error) {
        throw this.translateActivePaymentViolation(error, payment.orderId);
      }
    });
  }

  private async lockOrder(
    manager: EntityManager,
    orderId: string,
  ): Promise<Order> {
    const order = await manager.findOne(Order, {
      where: { id: orderId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order) {
      throw new OrderNotFoundException(orderId);
    }
    return order;
  }

  private async assertPayable(
    manager: EntityManager,
    order: Order,
  ): Promise<void> {
    if (order.status !== OrderStatus.PendingPayment) {
      throw new OrderNotAwaitingPaymentException(order.id, order.status);
    }
    await this.assertNoActivePayment(manager, order.id);
    await this.assertStockAvailable(manager, order.id);
  }

  private async createPendingPayment(
    manager: EntityManager,
    order: Order,
    registration: PaymentRegistration,
  ): Promise<Payment> {
    const payment = await manager.save(
      manager.create(Payment, {
        orderId: order.id,
        amountCents: order.totalCents,
        currency: PAYMENT_CURRENCY,
        method: registration.method,
        status: PaymentStatus.Pending,
        idempotencyKey: registration.idempotencyKey,
        requestHash: registration.requestHash,
      }),
    );
    await this.transitions.recordEvent(manager, payment.id, null, {
      toStatus: PaymentStatus.Pending,
      source: PaymentEventSource.Api,
      payload: { method: registration.method },
    });
    return payment;
  }

  private async assertNoActivePayment(
    manager: EntityManager,
    orderId: string,
  ): Promise<void> {
    const hasActivePayment = await manager.exists(Payment, {
      where: { orderId, status: In(ACTIVE_PAYMENT_STATUSES) },
    });
    if (hasActivePayment) {
      throw new ActivePaymentExistsException(orderId);
    }
  }

  private async assertStockAvailable(
    manager: EntityManager,
    orderId: string,
  ): Promise<void> {
    const items = await manager.find(OrderItem, {
      where: { orderId },
      relations: { product: true },
    });
    resolveAvailableItems(
      items,
      items.map((item) => item.product),
    );
  }
  private translateActivePaymentViolation(
    error: unknown,
    orderId: string,
  ): unknown {
    return isUniqueViolation(error, ONE_ACTIVE_PAYMENT_PER_ORDER_INDEX)
      ? new ActivePaymentExistsException(orderId)
      : error;
  }
}
