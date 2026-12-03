import { HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError, Repository } from 'typeorm';
import {
  EnvironmentVariables,
  NodeEnvironment,
} from '../../../config/environment';
import {
  GatewayPayment,
  PaymentGateway,
  SimulatedPaymentStatus,
} from '../../../integrations/payment-gateway/payment-gateway.interface';
import { PaymentGatewayException } from '../../../integrations/payment-gateway/payment-gateway.exception';
import { IdempotencyKeyReusedException } from '../exceptions/idempotency-key-reused.exception';
import { InvalidPaymentTransitionException } from '../exceptions/invalid-payment-transition.exception';
import { PaymentNotFoundException } from '../exceptions/payment-not-found.exception';
import { PaymentNotRegisteredException } from '../exceptions/payment-not-registered.exception';
import { PaymentSubmissionFailedException } from '../exceptions/payment-submission-failed.exception';
import { SimulationNotAllowedException } from '../exceptions/simulation-not-allowed.exception';
import { PaymentEventSource } from '../models/payment-event-source.enum';
import { PaymentMethod } from '../models/payment-method.enum';
import { PaymentStatus } from '../models/payment-status.enum';
import { IDEMPOTENCY_KEY_CONSTRAINT, Payment } from '../models/payment.entity';
import { SyncOutcome } from '../views/payment-sync.view';
import { PaymentRegistrationService } from './payment-registration.service';
import { hashPaymentRequest } from './payment-request-hash';
import { PaymentTransitionService } from './payment-transition.service';
import { PaymentsService } from './payments.service';

const ORDER_ID = 'order-1';
const IDEMPOTENCY_KEY = 'idem-key-123';
const PIX_REQUEST = { method: PaymentMethod.Pix };
const PIX_REQUEST_HASH = hashPaymentRequest(ORDER_ID, PIX_REQUEST);

function payment(overrides: Partial<Payment> = {}): Payment {
  return Object.assign(new Payment(), {
    id: 'payment-1',
    orderId: ORDER_ID,
    externalId: null,
    amountCents: 17970,
    currency: 'BRL',
    method: PaymentMethod.Pix,
    status: PaymentStatus.Pending,
    pixCode: null,
    idempotencyKey: IDEMPOTENCY_KEY,
    requestHash: PIX_REQUEST_HASH,
    failureReason: null,
    ...overrides,
  });
}

function gatewayResult(status: PaymentStatus): GatewayPayment {
  return {
    externalId: 'payments_ext',
    status,
    pixCode: null,
    amountCents: 17970,
    raw: { id: 'payments_ext', status },
  };
}

function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT ...', [], {
    code: '23505',
    constraint,
  } as unknown as Error);
}

async function rejectionOf(action: Promise<unknown>): Promise<unknown> {
  try {
    await action;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

describe('PaymentsService', () => {
  let repository: jest.Mocked<
    Pick<Repository<Payment>, 'findOneBy' | 'findOneByOrFail'>
  >;
  let registration: jest.Mocked<
    Pick<PaymentRegistrationService, 'register' | 'reopenForRetry'>
  >;
  let transitions: jest.Mocked<
    Pick<PaymentTransitionService, 'transition' | 'applyGatewayResult'>
  >;
  let gateway: jest.Mocked<PaymentGateway>;
  let service: PaymentsService;

  function createService(nodeEnv = NodeEnvironment.Development): void {
    const config = { get: () => nodeEnv };
    service = new PaymentsService(
      repository as unknown as Repository<Payment>,
      registration as unknown as PaymentRegistrationService,
      transitions as unknown as PaymentTransitionService,
      gateway,
      config as unknown as ConfigService<EnvironmentVariables, true>,
    );
  }

  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  beforeEach(() => {
    repository = {
      findOneBy: jest.fn().mockResolvedValue(null),
      findOneByOrFail: jest.fn(),
    };
    registration = { register: jest.fn(), reopenForRetry: jest.fn() };
    transitions = { transition: jest.fn(), applyGatewayResult: jest.fn() };
    gateway = {
      createPayment: jest.fn(),
      getPayment: jest.fn(),
      cancelPayment: jest.fn(),
      refundPayment: jest.fn(),
      retryPayment: jest.fn(),
    };
    createService();
  });

  describe('createForOrder', () => {
    it('registers the payment, submits it and applies the gateway result', async () => {
      const registered = payment();
      const approved = payment({ status: PaymentStatus.Approved });
      const result = gatewayResult(PaymentStatus.Approved);
      registration.register.mockResolvedValue({
        payment: registered,
        alreadyRegistered: false,
      });
      gateway.createPayment.mockResolvedValue(result);
      transitions.applyGatewayResult.mockResolvedValue(approved);

      const created = await service.createForOrder(
        ORDER_ID,
        {
          method: PaymentMethod.Card,
          simulateStatus: SimulatedPaymentStatus.Approved,
        },
        IDEMPOTENCY_KEY,
      );

      expect(registration.register).toHaveBeenCalledWith({
        orderId: ORDER_ID,
        method: PaymentMethod.Card,
        idempotencyKey: IDEMPOTENCY_KEY,
        requestHash: hashPaymentRequest(ORDER_ID, {
          method: PaymentMethod.Card,
          simulateStatus: SimulatedPaymentStatus.Approved,
        }),
      });
      expect(gateway.createPayment).toHaveBeenCalledWith({
        reference: 'payment-1',
        amountCents: 17970,
        currency: 'BRL',
        method: PaymentMethod.Pix,
        description: 'Pedido order-1 - loja-virtual',
        metadata: { orderId: ORDER_ID, paymentId: 'payment-1' },
        simulatedStatus: SimulatedPaymentStatus.Approved,
      });
      expect(transitions.applyGatewayResult).toHaveBeenCalledWith(
        'payment-1',
        result,
      );
      expect(created).toEqual({ payment: approved, replayed: false });
    });

    it('replays an existing payment for the same key and body without calling the gateway', async () => {
      const existing = payment({ status: PaymentStatus.Approved });
      repository.findOneBy.mockResolvedValue(existing);

      const replay = await service.createForOrder(
        ORDER_ID,
        PIX_REQUEST,
        IDEMPOTENCY_KEY,
      );

      expect(replay).toEqual({ payment: existing, replayed: true });
      expect(registration.register).not.toHaveBeenCalled();
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });

    it('rejects the same key with a different body', async () => {
      repository.findOneBy.mockResolvedValue(payment());

      const error = await rejectionOf(
        service.createForOrder(
          ORDER_ID,
          { method: PaymentMethod.Card },
          IDEMPOTENCY_KEY,
        ),
      );

      expect(error).toBeInstanceOf(IdempotencyKeyReusedException);
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });

    it('rejects the same key reused for another order', async () => {
      repository.findOneBy.mockResolvedValue(payment());

      await expect(
        service.createForOrder('order-2', PIX_REQUEST, IDEMPOTENCY_KEY),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedException);
    });

    it('replays when a concurrent request registered the key under the order lock', async () => {
      const concurrent = payment();
      registration.register.mockResolvedValue({
        payment: concurrent,
        alreadyRegistered: true,
      });

      const replay = await service.createForOrder(
        ORDER_ID,
        PIX_REQUEST,
        IDEMPOTENCY_KEY,
      );

      expect(replay).toEqual({ payment: concurrent, replayed: true });
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });

    it('replays when the unique constraint on the key catches a race', async () => {
      const winner = payment();
      registration.register.mockRejectedValue(
        uniqueViolation(IDEMPOTENCY_KEY_CONSTRAINT),
      );
      repository.findOneByOrFail.mockResolvedValue(winner);

      const replay = await service.createForOrder(
        ORDER_ID,
        PIX_REQUEST,
        IDEMPOTENCY_KEY,
      );

      expect(repository.findOneByOrFail).toHaveBeenCalledWith({
        idempotencyKey: IDEMPOTENCY_KEY,
      });
      expect(replay).toEqual({ payment: winner, replayed: true });
    });

    it('propagates other database errors', async () => {
      const otherViolation = uniqueViolation('some_other_constraint');
      registration.register.mockRejectedValue(otherViolation);

      await expect(
        service.createForOrder(ORDER_ID, PIX_REQUEST, IDEMPOTENCY_KEY),
      ).rejects.toBe(otherViolation);
    });

    it('marks the payment as failed and reports the gateway status when submission fails', async () => {
      registration.register.mockResolvedValue({
        payment: payment(),
        alreadyRegistered: false,
      });
      gateway.createPayment.mockRejectedValue(
        PaymentGatewayException.unavailable('Gateway respondeu HTTP 503.'),
      );

      const error = await rejectionOf(
        service.createForOrder(ORDER_ID, PIX_REQUEST, IDEMPOTENCY_KEY),
      );

      expect(transitions.transition).toHaveBeenCalledWith('payment-1', {
        toStatus: PaymentStatus.Failed,
        source: PaymentEventSource.Gateway,
        failureReason: 'Gateway respondeu HTTP 503.',
        payload: { failureReason: 'Gateway respondeu HTTP 503.' },
      });
      expect(error).toBeInstanceOf(PaymentSubmissionFailedException);
      expect((error as PaymentSubmissionFailedException).getStatus()).toBe(
        HttpStatus.SERVICE_UNAVAILABLE,
      );
      expect((error as PaymentSubmissionFailedException).message).toContain(
        "O pagamento payment-1 foi registrado com status 'failed'",
      );
    });

    it('still reports the gateway failure when marking the payment as failed also fails', async () => {
      registration.register.mockResolvedValue({
        payment: payment(),
        alreadyRegistered: false,
      });
      gateway.createPayment.mockRejectedValue(
        PaymentGatewayException.timeout('timeout'),
      );
      transitions.transition.mockRejectedValue(new Error('database down'));

      const error = await rejectionOf(
        service.createForOrder(ORDER_ID, PIX_REQUEST, IDEMPOTENCY_KEY),
      );

      expect(error).toBeInstanceOf(PaymentSubmissionFailedException);
      expect((error as PaymentSubmissionFailedException).getStatus()).toBe(
        HttpStatus.GATEWAY_TIMEOUT,
      );
    });

    it('does not mark the payment as failed for errors that are not from the gateway', async () => {
      const unexpected = new Error('bug');
      registration.register.mockResolvedValue({
        payment: payment(),
        alreadyRegistered: false,
      });
      gateway.createPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Approved),
      );
      transitions.applyGatewayResult.mockRejectedValue(unexpected);

      await expect(
        service.createForOrder(ORDER_ID, PIX_REQUEST, IDEMPOTENCY_KEY),
      ).rejects.toBe(unexpected);
      expect(transitions.transition).not.toHaveBeenCalled();
    });

    it('refuses simulateStatus in production before touching anything', async () => {
      createService(NodeEnvironment.Production);

      await expect(
        service.createForOrder(
          ORDER_ID,
          {
            method: PaymentMethod.Card,
            simulateStatus: SimulatedPaymentStatus.Approved,
          },
          IDEMPOTENCY_KEY,
        ),
      ).rejects.toBeInstanceOf(SimulationNotAllowedException);
      expect(repository.findOneBy).not.toHaveBeenCalled();
      expect(registration.register).not.toHaveBeenCalled();
    });
  });

  describe('cancel and refund', () => {
    it('cancels a pending payment through the gateway', async () => {
      const canceled = payment({ status: PaymentStatus.Canceled });
      const result = gatewayResult(PaymentStatus.Canceled);
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext' }),
      );
      gateway.cancelPayment.mockResolvedValue(result);
      transitions.transition.mockResolvedValue(canceled);

      await expect(service.cancel('payment-1')).resolves.toBe(canceled);
      expect(gateway.cancelPayment).toHaveBeenCalledWith('payments_ext');
      expect(transitions.transition).toHaveBeenCalledWith('payment-1', {
        toStatus: PaymentStatus.Canceled,
        source: PaymentEventSource.Gateway,
        payload: result.raw,
      });
    });

    it('refunds an approved payment through the gateway', async () => {
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext', status: PaymentStatus.Approved }),
      );
      gateway.refundPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Refunded),
      );

      await service.refund('payment-1');

      expect(gateway.refundPayment).toHaveBeenCalledWith('payments_ext');
      expect(transitions.transition).toHaveBeenCalledWith(
        'payment-1',
        expect.objectContaining({ toStatus: PaymentStatus.Refunded }),
      );
    });

    it.each([
      ['cancel an approved payment', 'cancel', PaymentStatus.Approved],
      ['cancel a refunded payment', 'cancel', PaymentStatus.Refunded],
      ['refund a pending payment', 'refund', PaymentStatus.Pending],
      ['refund a canceled payment', 'refund', PaymentStatus.Canceled],
    ] as const)(
      'refuses to %s before calling the gateway',
      async (_label, action, status) => {
        repository.findOneBy.mockResolvedValue(
          payment({ externalId: 'payments_ext', status }),
        );

        await expect(service[action]('payment-1')).rejects.toBeInstanceOf(
          InvalidPaymentTransitionException,
        );
        expect(gateway.cancelPayment).not.toHaveBeenCalled();
        expect(gateway.refundPayment).not.toHaveBeenCalled();
        expect(transitions.transition).not.toHaveBeenCalled();
      },
    );

    it('refuses a payment the gateway does not know yet', async () => {
      repository.findOneBy.mockResolvedValue(payment({ externalId: null }));

      await expect(service.cancel('payment-1')).rejects.toBeInstanceOf(
        PaymentNotRegisteredException,
      );
      expect(gateway.cancelPayment).not.toHaveBeenCalled();
    });

    it('keeps the local status when the gateway confirms something else', async () => {
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext' }),
      );
      gateway.cancelPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Approved),
      );

      const error = await rejectionOf(service.cancel('payment-1'));

      expect(error).toBeInstanceOf(PaymentGatewayException);
      expect((error as PaymentGatewayException).getStatus()).toBe(
        HttpStatus.BAD_GATEWAY,
      );
      expect(transitions.transition).not.toHaveBeenCalled();
    });

    it('keeps the local status when the gateway call fails', async () => {
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext' }),
      );
      gateway.cancelPayment.mockRejectedValue(
        PaymentGatewayException.unavailable('down'),
      );

      await expect(service.cancel('payment-1')).rejects.toBeInstanceOf(
        PaymentGatewayException,
      );
      expect(transitions.transition).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown payment', async () => {
      await expect(service.refund('missing')).rejects.toBeInstanceOf(
        PaymentNotFoundException,
      );
    });
  });

  describe('retry', () => {
    it('asks the gateway to retry a payment it already knows', async () => {
      const reopened = payment({ externalId: 'payments_ext' });
      registration.reopenForRetry.mockResolvedValue(reopened);
      gateway.retryPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Pending),
      );

      await service.retry('payment-1');

      expect(gateway.retryPayment).toHaveBeenCalledWith('payments_ext');
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });

    it('creates the payment again when the gateway never received it', async () => {
      registration.reopenForRetry.mockResolvedValue(payment());
      gateway.createPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Pending),
      );

      await service.retry('payment-1');

      expect(gateway.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({ reference: 'payment-1' }),
      );
      expect(gateway.retryPayment).not.toHaveBeenCalled();
    });

    it('does not call the gateway when the payment cannot be reopened', async () => {
      registration.reopenForRetry.mockRejectedValue(
        new InvalidPaymentTransitionException(
          PaymentStatus.Declined,
          PaymentStatus.Pending,
          [],
        ),
      );

      await expect(service.retry('payment-1')).rejects.toBeInstanceOf(
        InvalidPaymentTransitionException,
      );
      expect(gateway.retryPayment).not.toHaveBeenCalled();
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });
  });

  describe('sync', () => {
    beforeEach(() => {
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext' }),
      );
    });

    it('reports unchanged when the gateway agrees', async () => {
      gateway.getPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Pending),
      );

      const result = await service.sync('payment-1');

      expect(result.outcome).toBe(SyncOutcome.Unchanged);
      expect(transitions.applyGatewayResult).not.toHaveBeenCalled();
    });

    it('applies a valid transition reported by the gateway', async () => {
      const approved = payment({ status: PaymentStatus.Approved });
      const remote = gatewayResult(PaymentStatus.Approved);
      gateway.getPayment.mockResolvedValue(remote);
      transitions.applyGatewayResult.mockResolvedValue(approved);

      const result = await service.sync('payment-1');

      expect(transitions.applyGatewayResult).toHaveBeenCalledWith(
        'payment-1',
        remote,
      );
      expect(result).toEqual({
        outcome: SyncOutcome.Updated,
        gatewayStatus: PaymentStatus.Approved,
        payment: approved,
      });
    });

    it('ignores an invalid transition reported by the gateway', async () => {
      repository.findOneBy.mockResolvedValue(
        payment({ externalId: 'payments_ext', status: PaymentStatus.Approved }),
      );
      gateway.getPayment.mockResolvedValue(
        gatewayResult(PaymentStatus.Pending),
      );

      const result = await service.sync('payment-1');

      expect(result.outcome).toBe(SyncOutcome.Ignored);
      expect(result.payment.status).toBe(PaymentStatus.Approved);
      expect(transitions.applyGatewayResult).not.toHaveBeenCalled();
    });
  });
});
