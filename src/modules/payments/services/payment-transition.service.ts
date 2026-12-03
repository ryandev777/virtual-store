import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { GatewayPayment } from '../../../integrations/payment-gateway/payment-gateway.interface';
import { OrderPaymentSyncService } from '../../orders/services/order-payment-sync.service';
import { PaymentNotFoundException } from '../exceptions/payment-not-found.exception';
import { PaymentEventSource } from '../models/payment-event-source.enum';
import { PaymentEvent } from '../models/payment-event.entity';
import { PaymentStatus } from '../models/payment-status.enum';
import { Payment } from '../models/payment.entity';
import { assertCanTransition } from './payment-state-machine';

export interface StatusChange {
  toStatus: PaymentStatus;
  source: PaymentEventSource;
  payload?: Record<string, unknown>;
  failureReason?: string;
}

export const FAILURE_REASON_BY_GATEWAY_STATUS: Partial<
  Record<PaymentStatus, string>
> = {
  [PaymentStatus.Declined]: 'Pagamento recusado pelo gateway.',
  [PaymentStatus.Failed]: 'O gateway informou falha no processamento.',
};

@Injectable()
export class PaymentTransitionService {
  private readonly logger = new Logger(PaymentTransitionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly orderPaymentSync: OrderPaymentSyncService,
  ) {}

  transition(paymentId: string, change: StatusChange): Promise<Payment> {
    return this.dataSource.transaction(async (manager) =>
      this.changeStatus(
        manager,
        await this.lockPayment(manager, paymentId),
        change,
      ),
    );
  }

  applyGatewayResult(
    paymentId: string,
    result: GatewayPayment,
  ): Promise<Payment> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await this.lockPayment(manager, paymentId);
      payment.externalId = result.externalId;
      payment.pixCode = result.pixCode ?? payment.pixCode;

      if (payment.status === result.status) {
        return manager.save(payment);
      }
      return this.changeStatus(manager, payment, {
        toStatus: result.status,
        source: PaymentEventSource.Gateway,
        payload: result.raw,
        failureReason: FAILURE_REASON_BY_GATEWAY_STATUS[result.status],
      });
    });
  }

  async lockPayment(
    manager: EntityManager,
    paymentId: string,
  ): Promise<Payment> {
    const payment = await manager.findOne(Payment, {
      where: { id: paymentId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payment) {
      throw new PaymentNotFoundException(paymentId);
    }
    return payment;
  }

  async changeStatus(
    manager: EntityManager,
    payment: Payment,
    change: StatusChange,
  ): Promise<Payment> {
    assertCanTransition(payment.status, change.toStatus);

    const fromStatus = payment.status;
    payment.status = change.toStatus;
    payment.failureReason = change.failureReason ?? null;
    const saved = await manager.save(payment);

    await this.orderPaymentSync.applyPaymentStatus(
      manager,
      payment.orderId,
      change.toStatus,
    );
    await this.recordEvent(manager, payment.id, fromStatus, change);

    this.logger.log(
      {
        paymentId: payment.id,
        orderId: payment.orderId,
        fromStatus,
        toStatus: change.toStatus,
        source: change.source,
      },
      'Payment status changed',
    );
    return saved;
  }

  async recordEvent(
    manager: EntityManager,
    paymentId: string,
    fromStatus: PaymentStatus | null,
    change: StatusChange,
  ): Promise<void> {
    await manager.save(PaymentEvent, {
      paymentId,
      fromStatus,
      toStatus: change.toStatus,
      source: change.source,
      payload: change.payload ?? null,
    });
  }
}
