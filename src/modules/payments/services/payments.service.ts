import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  EnvironmentVariables,
  NodeEnvironment,
} from '../../../config/environment';
import { isUniqueViolation } from '../../../database/postgres-errors';
import {
  type GatewayPayment,
  PAYMENT_GATEWAY,
  type PaymentGateway,
  SimulatedPaymentStatus,
} from '../../../integrations/payment-gateway/payment-gateway.interface';
import { PaymentGatewayException } from '../../../integrations/payment-gateway/payment-gateway.exception';
import { CreatePaymentDto } from '../dtos/create-payment.dto';
import { IdempotencyKeyReusedException } from '../exceptions/idempotency-key-reused.exception';
import { PaymentNotFoundException } from '../exceptions/payment-not-found.exception';
import { PaymentNotRegisteredException } from '../exceptions/payment-not-registered.exception';
import { PaymentSubmissionFailedException } from '../exceptions/payment-submission-failed.exception';
import { SimulationNotAllowedException } from '../exceptions/simulation-not-allowed.exception';
import { PaymentEventSource } from '../models/payment-event-source.enum';
import { PaymentStatus } from '../models/payment-status.enum';
import { IDEMPOTENCY_KEY_CONSTRAINT, Payment } from '../models/payment.entity';
import { SyncOutcome } from '../views/payment-sync.view';
import { PaymentRegistrationService } from './payment-registration.service';
import { hashPaymentRequest } from './payment-request-hash';
import { assertCanTransition, canTransition } from './payment-state-machine';
import { PaymentTransitionService } from './payment-transition.service';

export interface PaymentCreationResult {
  payment: Payment;
  replayed: boolean;
}

export interface PaymentSyncResult {
  outcome: SyncOutcome;
  gatewayStatus: PaymentStatus;
  payment: Payment;
}

type GatewayAction = (externalId: string) => Promise<GatewayPayment>;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly simulationAllowed: boolean;

  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    private readonly registration: PaymentRegistrationService,
    private readonly transitions: PaymentTransitionService,
    @Inject(PAYMENT_GATEWAY)
    private readonly gateway: PaymentGateway,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.simulationAllowed =
      config.get('NODE_ENV', { infer: true }) !== NodeEnvironment.Production;
  }

  async createForOrder(
    orderId: string,
    dto: CreatePaymentDto,
    idempotencyKey: string,
  ): Promise<PaymentCreationResult> {
    if (dto.simulateStatus && !this.simulationAllowed) {
      throw new SimulationNotAllowedException();
    }

    const requestHash = hashPaymentRequest(orderId, dto);
    const registered = await this.registerOrReplay(
      orderId,
      dto,
      idempotencyKey,
      requestHash,
    );
    if (registered.replayed) {
      return registered;
    }

    return {
      payment: await this.submitToGateway(
        registered.payment,
        dto.simulateStatus,
      ),
      replayed: false,
    };
  }

  cancel(paymentId: string): Promise<Payment> {
    return this.runGatewayAction(paymentId, PaymentStatus.Canceled, (id) =>
      this.gateway.cancelPayment(id),
    );
  }

  refund(paymentId: string): Promise<Payment> {
    return this.runGatewayAction(paymentId, PaymentStatus.Refunded, (id) =>
      this.gateway.refundPayment(id),
    );
  }

  async retry(paymentId: string): Promise<Payment> {
    const payment = await this.registration.reopenForRetry(paymentId);
    return this.submitToGateway(payment);
  }

  async sync(paymentId: string): Promise<PaymentSyncResult> {
    const payment = await this.findOrFail(paymentId);
    const result = await this.gateway.getPayment(
      this.requireExternalId(payment),
    );
    const gatewayStatus = result.status;

    if (gatewayStatus === payment.status) {
      return { outcome: SyncOutcome.Unchanged, gatewayStatus, payment };
    }
    if (!canTransition(payment.status, gatewayStatus)) {
      this.logger.warn(
        { paymentId, localStatus: payment.status, gatewayStatus },
        'Gateway status ignored: not a valid transition',
      );
      return { outcome: SyncOutcome.Ignored, gatewayStatus, payment };
    }
    return {
      outcome: SyncOutcome.Updated,
      gatewayStatus,
      payment: await this.transitions.applyGatewayResult(paymentId, result),
    };
  }

  private async runGatewayAction(
    paymentId: string,
    targetStatus: PaymentStatus,
    action: GatewayAction,
  ): Promise<Payment> {
    const payment = await this.findOrFail(paymentId);
    assertCanTransition(payment.status, targetStatus);

    const result = await action(this.requireExternalId(payment));
    if (result.status !== targetStatus) {
      throw PaymentGatewayException.rejected(
        `O gateway confirmou o status '${result.status}' em vez de '${targetStatus}'.`,
      );
    }
    return this.transitions.transition(paymentId, {
      toStatus: targetStatus,
      source: PaymentEventSource.Gateway,
      payload: result.raw,
    });
  }

  private async findOrFail(paymentId: string): Promise<Payment> {
    const payment = await this.payments.findOneBy({ id: paymentId });
    if (!payment) {
      throw new PaymentNotFoundException(paymentId);
    }
    return payment;
  }

  private requireExternalId(payment: Payment): string {
    if (!payment.externalId) {
      throw new PaymentNotRegisteredException(payment.id);
    }
    return payment.externalId;
  }

  private async registerOrReplay(
    orderId: string,
    dto: CreatePaymentDto,
    idempotencyKey: string,
    requestHash: string,
  ): Promise<PaymentCreationResult> {
    const existing = await this.payments.findOneBy({ idempotencyKey });
    if (existing) {
      return this.replay(existing, requestHash);
    }

    try {
      const { payment, alreadyRegistered } = await this.registration.register({
        orderId,
        method: dto.method,
        idempotencyKey,
        requestHash,
      });
      return alreadyRegistered
        ? this.replay(payment, requestHash)
        : { payment, replayed: false };
    } catch (error) {
      if (isUniqueViolation(error, IDEMPOTENCY_KEY_CONSTRAINT)) {
        return this.replay(
          await this.payments.findOneByOrFail({ idempotencyKey }),
          requestHash,
        );
      }
      throw error;
    }
  }

  private replay(payment: Payment, requestHash: string): PaymentCreationResult {
    if (payment.requestHash !== requestHash) {
      throw new IdempotencyKeyReusedException();
    }
    return { payment, replayed: true };
  }

  private async submitToGateway(
    payment: Payment,
    simulatedStatus?: SimulatedPaymentStatus,
  ): Promise<Payment> {
    try {
      const result = payment.externalId
        ? await this.gateway.retryPayment(payment.externalId)
        : await this.gateway.createPayment({
            reference: payment.id,
            amountCents: payment.amountCents,
            currency: payment.currency,
            method: payment.method,
            description: `Pedido ${payment.orderId} - loja-virtual`,
            metadata: { orderId: payment.orderId, paymentId: payment.id },
            simulatedStatus,
          });
      return await this.transitions.applyGatewayResult(payment.id, result);
    } catch (error) {
      if (!(error instanceof PaymentGatewayException)) {
        throw error;
      }
      await this.markAsFailed(payment.id, error);
      throw new PaymentSubmissionFailedException(payment.id, error);
    }
  }

  private async markAsFailed(
    paymentId: string,
    error: PaymentGatewayException,
  ): Promise<void> {
    try {
      await this.transitions.transition(paymentId, {
        toStatus: PaymentStatus.Failed,
        source: PaymentEventSource.Gateway,
        failureReason: error.failureReason,
        payload: { failureReason: error.failureReason },
      });
    } catch (markError) {
      this.logger.error(
        {
          paymentId,
          failureReason: error.failureReason,
          markError: markError instanceof Error ? markError.message : markError,
        },
        'Could not mark payment as failed',
      );
    }
  }
}
