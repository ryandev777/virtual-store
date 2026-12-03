import { HttpStatus } from '@nestjs/common';
import { isAxiosError } from 'axios';
import { PaymentGatewayException } from './payment-gateway.exception';

export type GatewayHttpMethod = 'GET' | 'POST';

const TIMEOUT_ERROR_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT']);
const NOT_PROCESSED_STATUSES = new Set<number>([
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.SERVICE_UNAVAILABLE,
]);
const MIN_SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;

export function isRetryableGatewayError(
  error: unknown,
  method: GatewayHttpMethod,
): boolean {
  if (!isAxiosError(error)) {
    return false;
  }
  const status = error.response?.status;
  if (method === 'POST') {
    return status !== undefined && NOT_PROCESSED_STATUSES.has(status);
  }
  return (
    status === undefined ||
    NOT_PROCESSED_STATUSES.has(status) ||
    status >= MIN_SERVER_ERROR_STATUS
  );
}

export function toPaymentGatewayException(
  error: unknown,
): PaymentGatewayException {
  if (error instanceof PaymentGatewayException) {
    return error;
  }
  if (!isAxiosError(error)) {
    return PaymentGatewayException.rejected(
      'Erro inesperado ao chamar o gateway.',
    );
  }
  if (error.response) {
    return fromHttpResponse(error.response.status, error.response.data);
  }
  if (error.code && TIMEOUT_ERROR_CODES.has(error.code)) {
    return PaymentGatewayException.timeout(
      'O gateway não respondeu dentro do tempo limite.',
    );
  }
  return PaymentGatewayException.unavailable(
    `Falha de conexão com o gateway (${error.code ?? 'erro de rede'}).`,
  );
}

function fromHttpResponse(
  status: number,
  body: unknown,
): PaymentGatewayException {
  const reason = `Gateway respondeu HTTP ${status}${describeErrorCode(body)}.`;
  return NOT_PROCESSED_STATUSES.has(status)
    ? PaymentGatewayException.unavailable(reason)
    : PaymentGatewayException.rejected(reason);
}

function describeErrorCode(body: unknown): string {
  if (
    typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
  ) {
    return ` (${body.error})`;
  }
  return '';
}
