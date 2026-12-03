import { OrderView } from '../src/modules/orders/views/order.view';
import { PaymentEventSource } from '../src/modules/payments/models/payment-event-source.enum';
import { PaymentDetailView } from '../src/modules/payments/views/payment-detail.view';
import { PaymentView } from '../src/modules/payments/views/payment.view';
import { WebhookResultView } from '../src/modules/webhooks/views/webhook-result.view';
import {
  CatalogFixture,
  createOrder,
  payOrder,
  seedCatalog,
  signedWebhook,
  stockOf,
  webhookEvent,
} from './helpers/fixtures';
import {
  gatewayPayment,
  mockGateway,
  resetGatewayMocks,
} from './helpers/gateway-mock';
import {
  api,
  bodyOf,
  closeTestApp,
  createTestApp,
  resetDatabase,
  TestContext,
} from './helpers/test-app';

const EXTERNAL_ID = 'payments_webhook_1';

describe('Payment webhooks (e2e)', () => {
  let context: TestContext;
  let catalog: CatalogFixture;
  let order: OrderView;
  let payment: PaymentView;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    resetGatewayMocks();
    await resetDatabase(context.dataSource);
    catalog = await seedCatalog(context.dataSource);
    order = await createOrder(context.server, [
      { productId: catalog.keyboard.id, quantity: 2 },
    ]);
    mockGateway('POST', '/payments', {
      status: 201,
      body: gatewayPayment(EXTERNAL_ID, 'pending'),
    });
    const response = await payOrder(context.server, order.id, {
      method: 'pix',
    }).expect(201);
    payment = bodyOf<PaymentView>(response);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  async function paymentDetail(): Promise<PaymentDetailView> {
    const response = await api(context.server)
      .get(`/payments/${payment.id}`)
      .expect(200);
    return bodyOf<PaymentDetailView>(response);
  }

  async function storedEvents(): Promise<number> {
    const rows: { count: string }[] = await context.dataSource.query(
      'SELECT count(*) FROM webhook_events',
    );
    return Number(rows[0].count);
  }

  it('applies an approval: payment approved, order paid, stock withdrawn', async () => {
    const response = await signedWebhook(
      context.server,
      webhookEvent(EXTERNAL_ID, 'approved'),
    ).expect(200);

    expect(bodyOf<WebhookResultView>(response)).toEqual(
      expect.objectContaining({ status: 'processed', outcome: 'applied' }),
    );
    const detail = await paymentDetail();
    expect(detail.status).toBe('approved');
    expect(detail.events.at(-1)).toEqual(
      expect.objectContaining({
        fromStatus: 'pending',
        toStatus: 'approved',
        source: 'webhook',
      }),
    );
    expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);
  });

  it('rejects an invalid signature with 401 and changes nothing', async () => {
    await signedWebhook(
      context.server,
      webhookEvent(EXTERNAL_ID, 'approved'),
      'a-different-secret-with-at-least-32-chars',
    ).expect(401);

    expect((await paymentDetail()).status).toBe('pending');
    expect(await storedEvents()).toBe(0);
  });

  it('acknowledges a duplicate event with 200 without reprocessing it', async () => {
    const event = webhookEvent(EXTERNAL_ID, 'approved');
    await signedWebhook(context.server, event).expect(200);

    const duplicate = await signedWebhook(context.server, event).expect(200);

    expect(bodyOf<WebhookResultView>(duplicate)).toEqual({
      eventId: event.eventId,
      status: 'duplicate',
      outcome: 'applied',
    });
    expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);
    expect(
      (await paymentDetail()).events.filter(
        (historyEvent) => historyEvent.source === PaymentEventSource.Webhook,
      ),
    ).toHaveLength(1);
  });

  it('processes concurrent deliveries of the same event exactly once', async () => {
    const event = webhookEvent(EXTERNAL_ID, 'approved');

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => signedWebhook(context.server, event)),
    );

    expect(
      responses
        .map((response) => bodyOf<WebhookResultView>(response).status)
        .sort(),
    ).toEqual([
      'duplicate',
      'duplicate',
      'duplicate',
      'duplicate',
      'processed',
    ]);
    expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);
    expect(await storedEvents()).toBe(1);
  });

  it('ignores an invalid transition but records the event', async () => {
    await signedWebhook(
      context.server,
      webhookEvent(EXTERNAL_ID, 'approved'),
    ).expect(200);

    const late = await signedWebhook(
      context.server,
      webhookEvent(EXTERNAL_ID, 'cancelled'),
    ).expect(200);

    expect(bodyOf<WebhookResultView>(late).outcome).toBe('ignored');
    expect((await paymentDetail()).status).toBe('approved');
    expect(await storedEvents()).toBe(2);
  });

  it('answers 404 for an unknown payment and stores nothing, so the gateway retries', async () => {
    await signedWebhook(
      context.server,
      webhookEvent('payments_unknown', 'approved'),
    ).expect(404);

    expect(await storedEvents()).toBe(0);
  });

  it('validates the signed body', async () => {
    await signedWebhook(context.server, {
      eventId: '',
      type: 'payment.status_changed',
      paymentId: EXTERNAL_ID,
      status: 'paid',
    }).expect(400);

    expect((await paymentDetail()).status).toBe('pending');
  });
});
