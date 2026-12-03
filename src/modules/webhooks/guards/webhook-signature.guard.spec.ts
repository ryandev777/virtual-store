import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiException } from '../../../common/exceptions/api.exception';
import { EnvironmentVariables } from '../../../config/environment';
import {
  signWebhookPayload,
  WEBHOOK_SIGNATURE_HEADER,
} from './webhook-signature';
import { WebhookSignatureGuard } from './webhook-signature.guard';

const SECRET = 'webhook-secret-with-at-least-32-characters';
const BODY = Buffer.from(
  '{"eventId":"evt_1","type":"payment.status_changed","paymentId":"payments_1","status":"approved"}',
);

interface FakeRequest {
  rawBody?: Buffer;
  headers: Record<string, string>;
}

function contextFor(request: FakeRequest): ExecutionContext {
  const http = {
    getRequest: () => ({
      rawBody: request.rawBody,
      header: (name: string) => request.headers[name.toLowerCase()],
    }),
  };
  return { switchToHttp: () => http } as unknown as ExecutionContext;
}

describe('WebhookSignatureGuard', () => {
  const config = { get: () => SECRET };
  const guard = new WebhookSignatureGuard(
    config as unknown as ConfigService<EnvironmentVariables, true>,
  );

  function expectUnauthorized(request: FakeRequest): void {
    try {
      guard.canActivate(contextFor(request));
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getStatus()).toBe(HttpStatus.UNAUTHORIZED);
      return;
    }
    throw new Error('Expected the guard to reject the request');
  }

  it('produces a sha256= prefixed hex HMAC', () => {
    expect(signWebhookPayload(BODY, SECRET)).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it('accepts a body signed with the shared secret', () => {
    const signature = signWebhookPayload(BODY, SECRET);

    expect(
      guard.canActivate(
        contextFor({
          rawBody: BODY,
          headers: { [WEBHOOK_SIGNATURE_HEADER]: signature },
        }),
      ),
    ).toBe(true);
  });

  it('rejects a request without signature', () => {
    expectUnauthorized({ rawBody: BODY, headers: {} });
  });

  it('rejects a signature made with another secret', () => {
    expectUnauthorized({
      rawBody: BODY,
      headers: {
        [WEBHOOK_SIGNATURE_HEADER]: signWebhookPayload(
          BODY,
          'another-secret-with-at-least-32-characters',
        ),
      },
    });
  });

  it('rejects a body changed after signing', () => {
    const tampered = Buffer.from(
      BODY.toString().replace('approved', 'refunded'),
    );

    expectUnauthorized({
      rawBody: tampered,
      headers: { [WEBHOOK_SIGNATURE_HEADER]: signWebhookPayload(BODY, SECRET) },
    });
  });

  it('rejects a signature without the sha256= prefix', () => {
    const hexOnly = signWebhookPayload(BODY, SECRET).replace('sha256=', '');

    expectUnauthorized({
      rawBody: BODY,
      headers: { [WEBHOOK_SIGNATURE_HEADER]: hexOnly },
    });
  });

  it('rejects a request whose raw body was not captured', () => {
    expectUnauthorized({
      headers: { [WEBHOOK_SIGNATURE_HEADER]: signWebhookPayload(BODY, SECRET) },
    });
  });
});
