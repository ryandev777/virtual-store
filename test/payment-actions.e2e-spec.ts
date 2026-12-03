import { ErrorResponseView } from '../src/common/views/error-response.view';
import { Page } from '../src/common/views/page.view';
import { OrderView } from '../src/modules/orders/views/order.view';
import { PaymentSyncView } from '../src/modules/payments/views/payment-sync.view';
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
import { TEST_GATEWAY_MAX_RETRIES } from './helpers/test-env';
import {
  api,
  bodyOf,
  closeTestApp,
  createTestApp,
  resetDatabase,
  TestContext,
} from './helpers/test-app';

const EXTERNAL_ID = 'payments_ext_1';

describe('Payment actions (e2e)', () => {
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

  async function createPayment(gatewayStatus: string): Promise<PaymentView> {
    mockGateway('POST', '/payments', {
      status: 201,
      body: gatewayPayment(EXTERNAL_ID, gatewayStatus),
    });
    const response = await payOrder(context.server, order.id, {
      method: 'card',
    }).expect(201);
    resetGatewayMocks();
    return bodyOf<PaymentView>(response);
  }

  async function orderStatus(): Promise<string> {
    const response = await api(context.server)
      .get(`/orders/${order.id}`)
      .expect(200);
    return bodyOf<OrderView>(response).status;
  }

  describe('cancel', () => {
    it('cancels a pending payment and the order', async () => {
      const payment = await createPayment('pending');
      const gateway = mockGateway('POST', `/payments/${EXTERNAL_ID}/cancel`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'cancelled'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/cancel`)
        .expect(200);

      expect(bodyOf<PaymentView>(response).status).toBe('canceled');
      expect(gateway.calls).toHaveLength(1);
      expect(await orderStatus()).toBe('canceled');
    });

    it('refuses to cancel an approved payment without calling the gateway', async () => {
      const payment = await createPayment('approved');
      const gateway = mockGateway('POST', `/payments/${EXTERNAL_ID}/cancel`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'cancelled'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/cancel`)
        .expect(409);

      expect(bodyOf<ErrorResponseView>(response).message).toBe(
        "Não é possível alterar o pagamento de 'approved' para 'canceled'. Transições permitidas a partir de 'approved': refunded.",
      );
      expect(gateway.calls).toHaveLength(0);
    });
  });

  describe('refund', () => {
    it('refunds an approved payment and returns the stock', async () => {
      const payment = await createPayment('approved');
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);
      mockGateway('POST', `/payments/${EXTERNAL_ID}/refund`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'refunded'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/refund`)
        .expect(200);

      expect(bodyOf<PaymentView>(response).status).toBe('refunded');
      expect(await orderStatus()).toBe('refunded');
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(5);
    });

    it('refuses to refund a pending payment without calling the gateway', async () => {
      const payment = await createPayment('pending');
      const gateway = mockGateway('POST', `/payments/${EXTERNAL_ID}/refund`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'refunded'),
      });

      await api(context.server)
        .post(`/payments/${payment.id}/refund`)
        .expect(409);
      expect(gateway.calls).toHaveLength(0);
    });

    it('keeps the payment approved when the gateway is unavailable', async () => {
      const payment = await createPayment('approved');
      const gateway = mockGateway('POST', `/payments/${EXTERNAL_ID}/refund`, {
        status: 503,
      });

      await api(context.server)
        .post(`/payments/${payment.id}/refund`)
        .expect(503);

      expect(gateway.calls).toHaveLength(1 + TEST_GATEWAY_MAX_RETRIES);
      const detail = await api(context.server)
        .get(`/payments/${payment.id}`)
        .expect(200);
      expect(bodyOf<PaymentView>(detail).status).toBe('approved');
      expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(3);
    });
  });

  describe('sync', () => {
    it('applies a valid status reported by the gateway', async () => {
      const payment = await createPayment('pending');
      mockGateway('GET', `/payments/${EXTERNAL_ID}`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'approved'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/sync`)
        .expect(200);

      expect(bodyOf<PaymentSyncView>(response)).toEqual(
        expect.objectContaining({
          outcome: 'updated',
          gatewayStatus: 'approved',
          payment: expect.objectContaining({ status: 'approved' }) as unknown,
        }),
      );
      expect(await orderStatus()).toBe('paid');
    });

    it('ignores an invalid status reported by the gateway', async () => {
      const payment = await createPayment('approved');
      mockGateway('GET', `/payments/${EXTERNAL_ID}`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'pending'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/sync`)
        .expect(200);

      expect(bodyOf<PaymentSyncView>(response).outcome).toBe('ignored');
      expect(bodyOf<PaymentSyncView>(response).payment.status).toBe('approved');
    });

    it('reports unchanged when both sides agree', async () => {
      const payment = await createPayment('pending');
      mockGateway('GET', `/payments/${EXTERNAL_ID}`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'pending'),
      });

      const response = await api(context.server)
        .post(`/payments/${payment.id}/sync`)
        .expect(200);

      expect(bodyOf<PaymentSyncView>(response).outcome).toBe('unchanged');
    });
  });

  describe('retry', () => {
    it('resubmits a payment that never reached the gateway', async () => {
      mockGateway('POST', '/payments', { status: 500 });
      const failed = await payOrder(context.server, order.id, {
        method: 'pix',
      }).expect(502);
      const paymentId = String(bodyOf<ErrorResponseView>(failed).message).match(
        /O pagamento ([0-9a-f-]{36})/,
      )?.[1];
      resetGatewayMocks();
      const gateway = mockGateway('POST', '/payments', {
        status: 201,
        body: gatewayPayment(EXTERNAL_ID, 'pending'),
      });

      const response = await api(context.server)
        .post(`/payments/${String(paymentId)}/retry`)
        .expect(200);

      expect(bodyOf<PaymentView>(response)).toEqual(
        expect.objectContaining({
          id: paymentId,
          status: 'pending',
          externalId: EXTERNAL_ID,
          failureReason: null,
        }),
      );
      expect(gateway.calls[0].body).toEqual(
        expect.objectContaining({ reference: paymentId }),
      );
    });

    it('asks the gateway to retry a payment it already knows', async () => {
      const payment = await createPayment('failed');
      const gateway = mockGateway('POST', `/payments/${EXTERNAL_ID}/retry`, {
        status: 200,
        body: gatewayPayment(EXTERNAL_ID, 'pending'),
      });

      await api(context.server)
        .post(`/payments/${payment.id}/retry`)
        .expect(200);

      expect(gateway.calls).toHaveLength(1);
    });

    it('refuses to retry a payment that did not fail', async () => {
      const payment = await createPayment('pending');

      await api(context.server)
        .post(`/payments/${payment.id}/retry`)
        .expect(409);
    });
  });

  describe('queries', () => {
    it('filters payments and validates the period', async () => {
      const payment = await createPayment('approved');

      const byStatus = await api(context.server)
        .get(`/payments?status=approved&method=card&orderId=${order.id}`)
        .expect(200);
      const none = await api(context.server)
        .get('/payments?status=refunded')
        .expect(200);
      const inverted = await api(context.server)
        .get(
          '/payments?createdFrom=2026-12-05T00:00:00Z&createdTo=2026-12-01T00:00:00Z',
        )
        .expect(400);

      expect(bodyOf<Page<PaymentView>>(byStatus).data).toEqual([
        expect.objectContaining({ id: payment.id }),
      ]);
      expect(bodyOf<Page<PaymentView>>(none).meta.total).toBe(0);
      expect(bodyOf<ErrorResponseView>(inverted).message).toBe(
        "O campo 'createdFrom' deve ser anterior ou igual ao campo 'createdTo'.",
      );
    });

    it('shows the current payment on the order', async () => {
      const payment = await createPayment('pending');

      const response = await api(context.server)
        .get(`/orders/${order.id}`)
        .expect(200);

      expect(bodyOf<OrderView>(response).currentPayment).toEqual(
        expect.objectContaining({ id: payment.id, status: 'pending' }),
      );
    });
  });
});
