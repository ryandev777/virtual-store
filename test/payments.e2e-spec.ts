import { randomUUID } from 'node:crypto';
import { ErrorResponseView } from '../src/common/views/error-response.view';
import { OrderView } from '../src/modules/orders/views/order.view';
import { PaymentDetailView } from '../src/modules/payments/views/payment-detail.view';
import { PaymentView } from '../src/modules/payments/views/payment.view';
import {
  CatalogFixture,
  createOrder,
  payOrder,
  seedCatalog,
  stockOf,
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
import {
  TEST_GATEWAY_MAX_RETRIES,
  TEST_GATEWAY_TIMEOUT_MS,
} from './helpers/test-env';

describe('Payment creation (e2e)', () => {
  let context: TestContext;
  let catalog: CatalogFixture;
  let order: OrderView;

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
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  async function paymentDetail(paymentId: string): Promise<PaymentDetailView> {
    const response = await api(context.server)
      .get(`/payments/${paymentId}`)
      .expect(200);
    return bodyOf<PaymentDetailView>(response);
  }

  async function orderStatus(): Promise<string> {
    const response = await api(context.server)
      .get(`/orders/${order.id}`)
      .expect(200);
    return bodyOf<OrderView>(response).status;
  }

  describe('success', () => {
    it('creates a pending pix payment with the order total', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_pix', 'pending', {
          amount: 699.8,
          pix_code: 'PIX-COPIA-E-COLA',
        }),
      });

      const response = await payOrder(context.server, order.id, {
        method: 'pix',
      }).expect(201);

      expect(bodyOf<PaymentView>(response)).toEqual(
        expect.objectContaining({
          orderId: order.id,
          externalId: 'payments_pix',
          amountCents: 69980,
          currency: 'BRL',
          method: 'pix',
          status: 'pending',
          pixCode: 'PIX-COPIA-E-COLA',
        }),
      );
      expect(gateway.calls).toHaveLength(1);
      expect(gateway.calls[0].body).toEqual(
        expect.objectContaining({
          amount: 699.8,
          currency: 'BRL',
          method: 'pix',
          reference: bodyOf<PaymentView>(response).id,
        }),
      );
      expect(gateway.calls[0].body).not.toHaveProperty('status');
    });

    it('approves a card payment, pays the order and withdraws stock', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_card', 'approved', { amount: 699.8 }),
      });

      const response = await payOrder(context.server, order.id, {
        method: 'card',
        simulateStatus: 'approved',
      }).expect(201);

      expect(bodyOf<PaymentView>(response).status).toBe('approved');
      expect(gateway.calls[0].body).toEqual(
        expect.objectContaining({ status: 'approved' }),
      );
      expect(await orderStatus()).toBe('paid');
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);

      const detail = await paymentDetail(bodyOf<PaymentView>(response).id);
      expect(
        detail.events.map((event) => [
          event.fromStatus,
          event.toStatus,
          event.source,
        ]),
      ).toEqual([
        [null, 'pending', 'api'],
        ['pending', 'approved', 'gateway'],
      ]);
    });

    it('records a declined card and allows a new attempt', async () => {
      mockGateway(
        'POST',
        '/payments',
        { status: 201, body: gatewayPayment('payments_1', 'declined') },
        { status: 201, body: gatewayPayment('payments_2', 'pending') },
      );

      const declined = await payOrder(context.server, order.id, {
        method: 'card',
        simulateStatus: 'declined',
      }).expect(201);
      await payOrder(context.server, order.id, { method: 'pix' }).expect(201);

      expect(bodyOf<PaymentView>(declined)).toEqual(
        expect.objectContaining({
          status: 'declined',
          failureReason: 'Pagamento recusado pelo gateway.',
        }),
      );
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(5);
    });
  });

  describe('validation', () => {
    it('requires the Idempotency-Key header', async () => {
      const response = await api(context.server)
        .post(`/orders/${order.id}/payments`)
        .send({ method: 'pix' })
        .expect(400);

      expect(bodyOf<ErrorResponseView>(response).message).toBe(
        "O header 'Idempotency-Key' é obrigatório.",
      );
    });

    it('rejects an invalid body without calling the gateway', async () => {
      const gateway = mockGateway('POST', '/payments', { status: 201 });

      const response = await payOrder(context.server, order.id, {
        method: 'boleto',
        amountCents: 1,
      }).expect(400);

      expect(bodyOf<ErrorResponseView>(response).message).toEqual([
        "O campo 'amountCents' não é permitido.",
        "O campo 'method' deve ser um destes valores: pix, card.",
      ]);
      expect(gateway.calls).toHaveLength(0);
    });

    it('returns 404 for an unknown order', async () => {
      await payOrder(context.server, randomUUID(), { method: 'pix' }).expect(
        404,
      );
    });

    it('refuses to pay an order whose items ran out of stock with 422', async () => {
      const gateway = mockGateway('POST', '/payments', { status: 201 });
      await context.dataSource.query(
        'UPDATE products SET stock = 1 WHERE id = $1',
        [catalog.keyboard.id],
      );

      await payOrder(context.server, order.id, { method: 'pix' }).expect(422);
      expect(gateway.calls).toHaveLength(0);
    });
  });

  describe('idempotency', () => {
    it('returns the same payment for the same key and body', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'pending'),
      });
      const key = randomUUID();

      const first = await payOrder(
        context.server,
        order.id,
        { method: 'pix' },
        key,
      ).expect(201);
      const replay = await payOrder(
        context.server,
        order.id,
        { method: 'pix' },
        key,
      ).expect(200);

      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(bodyOf<PaymentView>(replay).id).toBe(
        bodyOf<PaymentView>(first).id,
      );
      expect(gateway.calls).toHaveLength(1);
    });

    it('rejects the same key with a different body with 409', async () => {
      mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'pending'),
      });
      const key = randomUUID();
      await payOrder(context.server, order.id, { method: 'pix' }, key).expect(
        201,
      );

      const response = await payOrder(
        context.server,
        order.id,
        { method: 'card' },
        key,
      ).expect(409);

      expect(bodyOf<ErrorResponseView>(response).message).toContain(
        'Idempotency-Key',
      );
    });

    it('creates a single payment for concurrent requests with the same key', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'pending'),
      });
      const key = randomUUID();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          payOrder(context.server, order.id, { method: 'pix' }, key),
        ),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 200, 200, 200, 201,
      ]);
      expect(
        new Set(responses.map((response) => bodyOf<PaymentView>(response).id))
          .size,
      ).toBe(1);
      expect(gateway.calls).toHaveLength(1);
    });

    it('allows only one active payment per order, even concurrently', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'pending'),
      });

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          payOrder(context.server, order.id, { method: 'pix' }),
        ),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409, 409, 409, 409,
      ]);
      expect(gateway.calls).toHaveLength(1);
    });

    it('refuses to pay an order that is already paid', async () => {
      mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'approved'),
      });
      await payOrder(context.server, order.id, {
        method: 'card',
        simulateStatus: 'approved',
      }).expect(201);

      const response = await payOrder(context.server, order.id, {
        method: 'pix',
      }).expect(409);

      expect(bodyOf<ErrorResponseView>(response).message).toContain("'paid'");
    });
  });

  describe('gateway failures', () => {
    async function expectFailedPayment(
      expectedStatus: number,
      expectedReason: string,
    ): Promise<void> {
      const response = await payOrder(context.server, order.id, {
        method: 'pix',
      }).expect(expectedStatus);
      const error = bodyOf<ErrorResponseView>(response);
      const paymentId = String(error.message).match(
        /O pagamento ([0-9a-f-]{36})/,
      )?.[1];

      expect(error.message).toContain("foi registrado com status 'failed'");
      expect(paymentId).toBeDefined();
      const detail = await paymentDetail(String(paymentId));
      expect(detail.status).toBe('failed');
      expect(detail.failureReason).toBe(expectedReason);
      expect(detail.events.at(-1)).toEqual(
        expect.objectContaining({
          fromStatus: 'pending',
          toStatus: 'failed',
          source: 'gateway',
        }),
      );
      expect(await orderStatus()).toBe('pending_payment');
    }

    it('gateway 401 -> 502, payment failed, no retry', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 401,
        body: { error: 'invalid_token' },
      });

      await expectFailedPayment(
        502,
        'Gateway respondeu HTTP 401 (invalid_token).',
      );
      expect(gateway.calls).toHaveLength(1);
    });

    it('gateway 500 -> 502, payment failed, POST not retried', async () => {
      const gateway = mockGateway('POST', '/payments', { status: 500 });

      await expectFailedPayment(502, 'Gateway respondeu HTTP 500.');
      expect(gateway.calls).toHaveLength(1);
    });

    it('gateway 503 -> retried, then 503 and payment failed', async () => {
      const gateway = mockGateway('POST', '/payments', { status: 503 });

      await expectFailedPayment(503, 'Gateway respondeu HTTP 503.');
      expect(gateway.calls).toHaveLength(1 + TEST_GATEWAY_MAX_RETRIES);
    });

    it('gateway 503 then success -> payment created', async () => {
      const gateway = mockGateway(
        'POST',
        '/payments',
        { status: 503 },
        { status: 201, body: gatewayPayment('payments_1', 'pending') },
      );

      await payOrder(context.server, order.id, { method: 'pix' }).expect(201);
      expect(gateway.calls).toHaveLength(2);
    });

    it('gateway timeout -> 504, payment failed, POST not retried', async () => {
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_late', 'pending'),
        delayMs: TEST_GATEWAY_TIMEOUT_MS * 3,
      });

      await expectFailedPayment(
        504,
        'O gateway não respondeu dentro do tempo limite.',
      );
      expect(gateway.calls).toHaveLength(1);
    });

    it('gateway confirming a different amount -> 502', async () => {
      mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_1', 'approved', { amount: 1 }),
      });

      await payOrder(context.server, order.id, { method: 'card' }).expect(502);
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(5);
    });

    it('a failed payment frees the order for a new attempt', async () => {
      mockGateway('POST', '/payments', { status: 500 });
      await payOrder(context.server, order.id, { method: 'pix' }).expect(502);
      resetGatewayMocks();
      mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment('payments_2', 'pending'),
      });

      await payOrder(context.server, order.id, { method: 'pix' }).expect(201);
    });
  });
});
