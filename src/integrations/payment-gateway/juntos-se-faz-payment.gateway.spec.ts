import { HttpService } from '@nestjs/axios';
import { HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosRequestConfig, AxiosResponse } from 'axios';
import { defer, Observable, of, throwError } from 'rxjs';
import {
  axiosResponse,
  httpError,
  networkError,
} from '../../../test/helpers/gateway-http';
import { EnvironmentVariables } from '../../config/environment';
import { PaymentMethod } from '../../modules/payments/models/payment-method.enum';
import { PaymentStatus } from '../../modules/payments/models/payment-status.enum';
import { JuntosSeFazPaymentGateway } from './juntos-se-faz-payment.gateway';
import {
  CreateGatewayPaymentInput,
  SimulatedPaymentStatus,
} from './payment-gateway.interface';
import { PaymentGatewayException } from './payment-gateway.exception';

const MAX_RETRIES = 2;

type Attempt = () => AxiosResponse<unknown>;

const PAYMENT_INPUT: CreateGatewayPaymentInput = {
  reference: 'payment-1',
  amountCents: 17970,
  currency: 'BRL',
  method: PaymentMethod.Card,
  description: 'Pedido order-1 - loja-virtual',
  metadata: { orderId: 'order-1', paymentId: 'payment-1' },
};

function succeed(data: Record<string, unknown>): Attempt {
  return () => axiosResponse(HttpStatus.OK, data);
}

function fail(error: Error): Attempt {
  return () => {
    throw error;
  };
}

describe('JuntosSeFazPaymentGateway', () => {
  let attempts: AxiosRequestConfig[];
  let gateway: JuntosSeFazPaymentGateway;

  function respondWith(...script: Attempt[]): void {
    const http = {
      request: (config: AxiosRequestConfig): Observable<AxiosResponse> =>
        defer(() => {
          attempts.push(config);
          const next = script[Math.min(attempts.length, script.length) - 1];
          try {
            return of(next());
          } catch (error) {
            return throwError(() => error);
          }
        }),
    };
    const settings: Partial<EnvironmentVariables> = {
      GATEWAY_MAX_RETRIES: MAX_RETRIES,
      GATEWAY_RETRY_DELAY_MS: 0,
    };
    const config = {
      get: (key: keyof EnvironmentVariables) => settings[key],
    };
    gateway = new JuntosSeFazPaymentGateway(
      http as unknown as HttpService,
      config as unknown as ConfigService<EnvironmentVariables, true>,
    );
  }

  async function failureOf(
    action: Promise<unknown>,
  ): Promise<PaymentGatewayException> {
    try {
      await action;
    } catch (error) {
      if (error instanceof PaymentGatewayException) {
        return error;
      }
      throw error;
    }
    throw new Error('Expected PaymentGatewayException to be thrown');
  }

  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  beforeEach(() => {
    attempts = [];
  });

  describe('createPayment', () => {
    it('sends the amount in reais and maps the response', async () => {
      respondWith(
        succeed({ id: 'payments_1', status: 'approved', amount: 179.7 }),
      );

      const payment = await gateway.createPayment({
        ...PAYMENT_INPUT,
        simulatedStatus: SimulatedPaymentStatus.Approved,
      });

      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toEqual({
        method: 'POST',
        url: '/payments',
        data: {
          amount: 179.7,
          currency: 'BRL',
          method: 'card',
          reference: 'payment-1',
          description: 'Pedido order-1 - loja-virtual',
          metadata: { orderId: 'order-1', paymentId: 'payment-1' },
          status: 'approved',
        },
      });
      expect(payment.externalId).toBe('payments_1');
      expect(payment.status).toBe(PaymentStatus.Approved);
    });

    it('does not send a status when no simulation was requested', async () => {
      respondWith(succeed({ id: 'payments_1', status: 'pending' }));

      await gateway.createPayment(PAYMENT_INPUT);

      expect(attempts[0].data).not.toHaveProperty('status');
    });

    it('rejects a response confirming a different amount', async () => {
      respondWith(
        succeed({ id: 'payments_1', status: 'approved', amount: 1.0 }),
      );

      const error = await failureOf(gateway.createPayment(PAYMENT_INPUT));

      expect(error.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
      expect(error.failureReason).toContain('difere do valor do pagamento');
    });

    it('does not retry a POST that may have been processed (500)', async () => {
      respondWith(fail(httpError(500)));

      const error = await failureOf(gateway.createPayment(PAYMENT_INPUT));

      expect(attempts).toHaveLength(1);
      expect(error.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    });

    it('does not retry a POST after a timeout', async () => {
      respondWith(fail(networkError('ECONNABORTED')));

      const error = await failureOf(gateway.createPayment(PAYMENT_INPUT));

      expect(attempts).toHaveLength(1);
      expect(error.getStatus()).toBe(HttpStatus.GATEWAY_TIMEOUT);
    });

    it('retries a POST the gateway refused to process (503)', async () => {
      respondWith(fail(httpError(503)));

      const error = await failureOf(gateway.createPayment(PAYMENT_INPUT));

      expect(attempts).toHaveLength(1 + MAX_RETRIES);
      expect(error.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    });

    it('succeeds when a retry works after a 429', async () => {
      respondWith(
        fail(httpError(429)),
        succeed({ id: 'payments_1', status: 'pending' }),
      );

      const payment = await gateway.createPayment(PAYMENT_INPUT);

      expect(attempts).toHaveLength(2);
      expect(payment.externalId).toBe('payments_1');
    });

    it('does not retry an authentication error', async () => {
      respondWith(fail(httpError(401, { error: 'invalid_token' })));

      const error = await failureOf(gateway.createPayment(PAYMENT_INPUT));

      expect(attempts).toHaveLength(1);
      expect(error.failureReason).toBe(
        'Gateway respondeu HTTP 401 (invalid_token).',
      );
    });
  });

  describe('getPayment', () => {
    it('retries server errors until the limit', async () => {
      respondWith(fail(httpError(500)));

      const error = await failureOf(gateway.getPayment('payments_1'));

      expect(attempts).toHaveLength(1 + MAX_RETRIES);
      expect(error.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    });

    it('recovers after a timeout', async () => {
      respondWith(
        fail(networkError('ECONNABORTED')),
        succeed({ id: 'payments_1', status: 'approved' }),
      );

      const payment = await gateway.getPayment('payments_1');

      expect(attempts).toHaveLength(2);
      expect(payment.status).toBe(PaymentStatus.Approved);
    });

    it('encodes the external id in the path', async () => {
      respondWith(succeed({ id: 'a/b?c', status: 'pending' }));

      await gateway.getPayment('a/b?c');

      expect(attempts[0].url).toBe('/payments/a%2Fb%3Fc');
    });
  });

  describe('actions', () => {
    it.each([
      ['cancelPayment', 'cancel'],
      ['refundPayment', 'refund'],
      ['retryPayment', 'retry'],
    ] as const)('%s calls POST /payments/:id/%s', async (method, action) => {
      respondWith(succeed({ id: 'payments_1', status: 'pending' }));

      await gateway[method]('payments_1');

      expect(attempts[0]).toEqual(
        expect.objectContaining({
          method: 'POST',
          url: `/payments/payments_1/${action}`,
        }),
      );
    });
  });
});
