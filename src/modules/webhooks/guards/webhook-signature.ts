import { createHmac } from 'node:crypto';

export const WEBHOOK_SIGNATURE_HEADER = 'x-webhook-signature';
export const WEBHOOK_SIGNATURE_PREFIX = 'sha256=';

export function signWebhookPayload(
  rawBody: Buffer | string,
  secret: string,
): string {
  const digest = createHmac('sha256', secret).update(rawBody).digest('hex');
  return `${WEBHOOK_SIGNATURE_PREFIX}${digest}`;
}
