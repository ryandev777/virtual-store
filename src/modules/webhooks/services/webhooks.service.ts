import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { paymentStatusFromGateway } from '../../../integrations/payment-gateway/gateway-payment.mapper';
import { PaymentEventSource } from '../../payments/models/payment-event-source.enum';
import { PaymentStatus } from '../../payments/models/payment-status.enum';
import { Payment } from '../../payments/models/payment.entity';
import { canTransition } from '../../payments/services/payment-state-machine';
import {
  FAILURE_REASON_BY_GATEWAY_STATUS,
  PaymentTransitionService,
} from '../../payments/services/payment-transition.service';
import { PaymentWebhookDto } from '../dtos/payment-webhook.dto';
import { WebhookPaymentNotFoundException } from '../exceptions/webhook-payment-not-found.exception';
import { WebhookEventOutcome } from '../models/webhook-event-outcome.enum';
import { WebhookEvent } from '../models/webhook-event.entity';
import {
  WebhookDeliveryStatus,
  WebhookResultView,
} from '../views/webhook-result.view';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly transitions: PaymentTransitionService,
  ) {}

  handlePaymentEvent(dto: PaymentWebhookDto): Promise<WebhookResultView> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await this.lockPaymentByExternalId(
        manager,
        dto.paymentId,
      );
      const toStatus = this.toPaymentStatus(dto.status);
      const outcome = this.decideOutcome(payment.status, toStatus);

      const isFirstDelivery = await this.registerEvent(
        manager,
        dto,
        payment.id,
        outcome,
      );
      if (!isFirstDelivery) {
        return this.duplicateResult(manager, dto.eventId);
      }

      if (outcome === WebhookEventOutcome.Applied) {
        await this.transitions.changeStatus(manager, payment, {
          toStatus,
          source: PaymentEventSource.Webhook,
          payload: { ...dto },
          failureReason: FAILURE_REASON_BY_GATEWAY_STATUS[toStatus],
        });
      }
      if (outcome === WebhookEventOutcome.Ignored) {
        this.logger.warn(
          {
            eventId: dto.eventId,
            paymentId: payment.id,
            localStatus: payment.status,
            notifiedStatus: toStatus,
          },
          'Webhook ignored: not a valid transition',
        );
      }
      return {
        eventId: dto.eventId,
        status: WebhookDeliveryStatus.Processed,
        outcome,
      };
    });
  }

  private async lockPaymentByExternalId(
    manager: EntityManager,
    externalId: string,
  ): Promise<Payment> {
    const payment = await manager.findOne(Payment, {
      where: { externalId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payment) {
      throw new WebhookPaymentNotFoundException(externalId);
    }
    return payment;
  }

  private toPaymentStatus(gatewayStatus: string): PaymentStatus {
    const status = paymentStatusFromGateway(gatewayStatus);
    if (!status) {
      throw new Error(`Unmapped gateway status: ${gatewayStatus}`);
    }
    return status;
  }

  private decideOutcome(
    current: PaymentStatus,
    notified: PaymentStatus,
  ): WebhookEventOutcome {
    if (current === notified) {
      return WebhookEventOutcome.Unchanged;
    }
    return canTransition(current, notified)
      ? WebhookEventOutcome.Applied
      : WebhookEventOutcome.Ignored;
  }

  private async registerEvent(
    manager: EntityManager,
    dto: PaymentWebhookDto,
    paymentId: string,
    outcome: WebhookEventOutcome,
  ): Promise<boolean> {
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(WebhookEvent)
      .values({
        eventId: dto.eventId,
        eventType: dto.type,
        paymentId,
        outcome,
        payload: { ...dto },
      })
      .orIgnore()
      .execute();
    return (result.raw as unknown[]).length > 0;
  }

  private async duplicateResult(
    manager: EntityManager,
    eventId: string,
  ): Promise<WebhookResultView> {
    const original = await manager.findOneByOrFail(WebhookEvent, { eventId });
    return {
      eventId,
      status: WebhookDeliveryStatus.Duplicate,
      outcome: original.outcome,
    };
  }
}
