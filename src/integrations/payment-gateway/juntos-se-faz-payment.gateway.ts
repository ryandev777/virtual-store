import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, Observable, retry, throwError, timer } from 'rxjs';
import { EnvironmentVariables } from '../../config/environment';
import {
  GatewayHttpMethod,
  isRetryableGatewayError,
  toPaymentGatewayException,
} from './gateway-error.mapper';
import { toGatewayPayment } from './gateway-payment.mapper';
import { centsToDecimal } from './money';
import {
  CreateGatewayPaymentInput,
  GatewayPayment,
  PaymentGateway,
} from './payment-gateway.interface';
import { PaymentGatewayException } from './payment-gateway.exception';

type PaymentAction = 'cancel' | 'refund' | 'retry';

@Injectable()
export class JuntosSeFazPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(JuntosSeFazPaymentGateway.name);
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;

  constructor(
    private readonly http: HttpService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.maxRetries = config.get('GATEWAY_MAX_RETRIES', { infer: true });
    this.retryDelayMs = config.get('GATEWAY_RETRY_DELAY_MS', { infer: true });
  }

  async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<GatewayPayment> {
    const payment = toGatewayPayment(
      await this.send('POST', '/payments', {
        amount: centsToDecimal(input.amountCents),
        currency: input.currency,
        method: input.method,
        reference: input.reference,
        description: input.description,
        metadata: input.metadata,
        ...(input.simulatedStatus && { status: input.simulatedStatus }),
      }),
    );
    this.assertAmountConfirmed(payment, input.amountCents);
    return payment;
  }

  async getPayment(externalId: string): Promise<GatewayPayment> {
    return toGatewayPayment(
      await this.send('GET', this.paymentPath(externalId)),
    );
  }

  cancelPayment(externalId: string): Promise<GatewayPayment> {
    return this.runAction(externalId, 'cancel');
  }

  refundPayment(externalId: string): Promise<GatewayPayment> {
    return this.runAction(externalId, 'refund');
  }

  retryPayment(externalId: string): Promise<GatewayPayment> {
    return this.runAction(externalId, 'retry');
  }

  private async runAction(
    externalId: string,
    action: PaymentAction,
  ): Promise<GatewayPayment> {
    return toGatewayPayment(
      await this.send('POST', `${this.paymentPath(externalId)}/${action}`),
    );
  }

  private paymentPath(externalId: string): string {
    return `/payments/${encodeURIComponent(externalId)}`;
  }

  private assertAmountConfirmed(
    payment: GatewayPayment,
    expectedCents: number,
  ): void {
    if (payment.amountCents !== null && payment.amountCents !== expectedCents) {
      throw PaymentGatewayException.rejected(
        `Valor confirmado pelo gateway (${payment.amountCents} centavos) difere do valor do pagamento (${expectedCents} centavos).`,
      );
    }
  }

  private async send(
    method: GatewayHttpMethod,
    path: string,
    body?: object,
  ): Promise<unknown> {
    const startedAt = Date.now();
    try {
      const response = await firstValueFrom(
        this.http.request<unknown>({ method, url: path, data: body }).pipe(
          retry({
            count: this.maxRetries,
            delay: (error: unknown, attempt) =>
              this.scheduleRetry(error, attempt, method, path),
          }),
        ),
      );
      this.logger.log(
        {
          method,
          path,
          status: response.status,
          durationMs: Date.now() - startedAt,
        },
        'Payment gateway request succeeded',
      );
      return response.data;
    } catch (error) {
      const exception = toPaymentGatewayException(error);
      this.logger.warn(
        {
          method,
          path,
          durationMs: Date.now() - startedAt,
          failureReason: exception.failureReason,
        },
        'Payment gateway request failed',
      );
      throw exception;
    }
  }

  private scheduleRetry(
    error: unknown,
    attempt: number,
    method: GatewayHttpMethod,
    path: string,
  ): Observable<number> {
    if (!isRetryableGatewayError(error, method)) {
      return throwError(() => error);
    }
    const delayMs = this.retryDelayMs * 2 ** (attempt - 1);
    this.logger.warn(
      { method, path, attempt, delayMs },
      'Retrying payment gateway request',
    );
    return timer(delayMs);
  }
}
