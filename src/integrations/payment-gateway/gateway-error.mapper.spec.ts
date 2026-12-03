import { HttpStatus } from '@nestjs/common';
import { httpError, networkError } from '../../../test/helpers/gateway-http';
import {
  GatewayHttpMethod,
  isRetryableGatewayError,
  toPaymentGatewayException,
} from './gateway-error.mapper';
import { PaymentGatewayException } from './payment-gateway.exception';

describe('gateway error mapper', () => {
  describe('isRetryableGatewayError', () => {
    it.each<[string, unknown, GatewayHttpMethod, boolean]>([
      ['GET 500', httpError(500), 'GET', true],
      ['GET 502', httpError(502), 'GET', true],
      ['GET 503', httpError(503), 'GET', true],
      ['GET 429', httpError(429), 'GET', true],
      ['GET timeout', networkError('ECONNABORTED'), 'GET', true],
      ['GET connection refused', networkError('ECONNREFUSED'), 'GET', true],
      ['GET 401', httpError(401), 'GET', false],
      ['GET 404', httpError(404), 'GET', false],
      ['POST 503', httpError(503), 'POST', true],
      ['POST 429', httpError(429), 'POST', true],
      ['POST 500', httpError(500), 'POST', false],
      ['POST 502', httpError(502), 'POST', false],
      ['POST timeout', networkError('ECONNABORTED'), 'POST', false],
      ['POST 422', httpError(422), 'POST', false],
      ['non-HTTP error', new Error('boom'), 'GET', false],
    ])('%s -> retry: %s', (_label, error, method, expected) => {
      expect(isRetryableGatewayError(error, method)).toBe(expected);
    });
  });

  describe('toPaymentGatewayException', () => {
    it.each<[string, unknown, HttpStatus, string]>([
      [
        'invalid token',
        httpError(401, { error: 'invalid_token' }),
        HttpStatus.BAD_GATEWAY,
        'Gateway respondeu HTTP 401 (invalid_token).',
      ],
      [
        'business rejection',
        httpError(422, { error: 'invalid_amount' }),
        HttpStatus.BAD_GATEWAY,
        'Gateway respondeu HTTP 422 (invalid_amount).',
      ],
      [
        'internal error without body',
        httpError(500, 'oops'),
        HttpStatus.BAD_GATEWAY,
        'Gateway respondeu HTTP 500.',
      ],
      [
        'rate limited',
        httpError(429),
        HttpStatus.SERVICE_UNAVAILABLE,
        'Gateway respondeu HTTP 429.',
      ],
      [
        'unavailable',
        httpError(503),
        HttpStatus.SERVICE_UNAVAILABLE,
        'Gateway respondeu HTTP 503.',
      ],
      [
        'timeout',
        networkError('ECONNABORTED'),
        HttpStatus.GATEWAY_TIMEOUT,
        'O gateway não respondeu dentro do tempo limite.',
      ],
      [
        'connection refused',
        networkError('ECONNREFUSED'),
        HttpStatus.SERVICE_UNAVAILABLE,
        'Falha de conexão com o gateway (ECONNREFUSED).',
      ],
      [
        'unexpected error',
        new TypeError('x is undefined'),
        HttpStatus.BAD_GATEWAY,
        'Erro inesperado ao chamar o gateway.',
      ],
    ])('%s', (_label, error, status, failureReason) => {
      const exception = toPaymentGatewayException(error);

      expect(exception.getStatus()).toBe(status);
      expect(exception.failureReason).toBe(failureReason);
    });

    it('never exposes the internal failure reason to the client', () => {
      const exception = toPaymentGatewayException(
        httpError(401, { error: 'invalid_token' }),
      );

      expect(exception.message).toBe(
        'O gateway de pagamento recusou ou não conseguiu processar a operação.',
      );
      expect(exception.message).not.toContain('invalid_token');
    });

    it('returns an existing PaymentGatewayException unchanged', () => {
      const original = PaymentGatewayException.timeout('já mapeado');

      expect(toPaymentGatewayException(original)).toBe(original);
    });
  });
});
