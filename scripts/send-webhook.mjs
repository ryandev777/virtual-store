import { createHmac, randomUUID } from 'node:crypto';
import process from 'node:process';
import 'dotenv/config';

const [externalPaymentId, status, eventId = `evt_${randomUUID()}`] =
  process.argv.slice(2);

if (!externalPaymentId || !status) {
  console.error(
    'Uso: npm run webhook:send -- <externalId do pagamento> <status> [eventId]',
  );
  console.error(
    'Exemplo: npm run webhook:send -- payments_b6b9acf89e72e2ef approved',
  );
  process.exit(1);
}

const secret = process.env.WEBHOOK_SECRET;
if (!secret) {
  console.error('WEBHOOK_SECRET não definido no .env.');
  process.exit(1);
}

const baseUrl =
  process.env.WEBHOOK_TARGET_URL ??
  `http://localhost:${process.env.APP_PORT ?? 3000}`;
const body = JSON.stringify({
  eventId,
  type: 'payment.status_changed',
  paymentId: externalPaymentId,
  status,
  occurredAt: new Date().toISOString(),
});
const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

const response = await fetch(`${baseUrl}/api/v1/webhooks/payments`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-webhook-signature': signature,
  },
  body,
});

console.log(`eventId: ${eventId}`);
console.log(`HTTP ${response.status}`);
console.log(JSON.stringify(await response.json(), null, 2));
