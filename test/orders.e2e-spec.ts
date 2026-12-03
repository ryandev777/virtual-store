import { ErrorResponseView } from '../src/common/views/error-response.view';
import { Page } from '../src/common/views/page.view';
import { OrderView } from '../src/modules/orders/views/order.view';
import {
  CatalogFixture,
  createOrder,
  seedCatalog,
  stockOf,
} from './helpers/fixtures';
import {
  api,
  bodyOf,
  closeTestApp,
  createTestApp,
  resetDatabase,
  TestContext,
} from './helpers/test-app';

describe('Orders (e2e)', () => {
  let context: TestContext;
  let catalog: CatalogFixture;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(context.dataSource);
    catalog = await seedCatalog(context.dataSource);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  it('creates an order with the total calculated on the server', async () => {
    const order = await createOrder(context.server, [
      { productId: catalog.keyboard.id, quantity: 2 },
      { productId: catalog.mug.id, quantity: 1 },
    ]);

    expect(order).toEqual(
      expect.objectContaining({
        status: 'pending_payment',
        totalCents: 2 * 34990 + 7990,
        currentPayment: null,
      }),
    );
    expect(order.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          productId: catalog.keyboard.id,
          productName: 'Teclado Mecânico',
          quantity: 2,
          unitPriceCents: 34990,
          subtotalCents: 69980,
        }),
      ]),
    );
  });

  it('does not reserve stock when the order is created', async () => {
    await createOrder(context.server, [
      { productId: catalog.keyboard.id, quantity: 2 },
    ]);

    expect(await stockOf(context.dataSource, catalog.keyboard.id)).toBe(5);
  });

  it('rejects a nonexistent product with 422', async () => {
    const missingId = '3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60';

    const response = await api(context.server)
      .post('/orders')
      .send({
        customerName: 'Cliente',
        customerEmail: 'cliente@example.com',
        items: [{ productId: missingId, quantity: 1 }],
      })
      .expect(422);

    expect(bodyOf<ErrorResponseView>(response).message).toEqual([
      `Produto ${missingId} não encontrado.`,
    ]);
  });

  it('rejects items without stock or inactive with 422, listing all of them', async () => {
    const response = await api(context.server)
      .post('/orders')
      .send({
        customerName: 'Cliente',
        customerEmail: 'cliente@example.com',
        items: [
          { productId: catalog.soldOut.id, quantity: 1 },
          { productId: catalog.inactive.id, quantity: 1 },
          { productId: catalog.keyboard.id, quantity: 6 },
        ],
      })
      .expect(422);

    expect(bodyOf<ErrorResponseView>(response).message).toEqual([
      "Estoque insuficiente para 'Moletom Edição Limitada': disponível 0, solicitado 1.",
      "O produto 'Relógio Clássico' está inativo.",
      "Estoque insuficiente para 'Teclado Mecânico': disponível 5, solicitado 6.",
    ]);
  });

  type OrderBody = Record<string, unknown>;

  const validOrder = (overrides: OrderBody = {}): OrderBody => ({
    customerName: 'Ana',
    customerEmail: 'ana@example.com',
    items: [{ productId: catalog.mug.id, quantity: 1 }],
    ...overrides,
  });

  it.each<[string, () => OrderBody, string]>([
    [
      'empty items',
      () => validOrder({ items: [] }),
      "O campo 'items' deve ter pelo menos 1 item(ns).",
    ],
    [
      'invalid e-mail',
      () => validOrder({ customerEmail: 'ana' }),
      "O campo 'customerEmail' deve ser um e-mail válido.",
    ],
    [
      'zero quantity',
      () => validOrder({ items: [{ productId: catalog.mug.id, quantity: 0 }] }),
      "O campo 'items.0.quantity' deve ser maior ou igual a 1.",
    ],
    [
      'client-provided total',
      () => validOrder({ totalCents: 1 }),
      "O campo 'totalCents' não é permitido.",
    ],
    [
      'client-provided unit price',
      () =>
        validOrder({
          items: [
            { productId: catalog.mug.id, quantity: 1, unitPriceCents: 1 },
          ],
        }),
      "O campo 'items.0.unitPriceCents' não é permitido.",
    ],
  ])('rejects %s with 400', async (_label, buildBody, expectedMessage) => {
    const response = await api(context.server)
      .post('/orders')
      .send(buildBody())
      .expect(400);

    expect(bodyOf<ErrorResponseView>(response).message).toContain(
      expectedMessage,
    );
  });

  it('rejects the same product twice in one order', async () => {
    await api(context.server)
      .post('/orders')
      .send({
        customerName: 'Ana',
        customerEmail: 'ana@example.com',
        items: [
          { productId: catalog.mug.id, quantity: 1 },
          { productId: catalog.mug.id, quantity: 2 },
        ],
      })
      .expect(400);
  });

  it('finds an order by id and lists orders paginated', async () => {
    const first = await createOrder(context.server, [
      { productId: catalog.mug.id, quantity: 1 },
    ]);
    const second = await createOrder(context.server, [
      { productId: catalog.keyboard.id, quantity: 1 },
    ]);

    const found = await api(context.server)
      .get(`/orders/${first.id}`)
      .expect(200);
    const page = await api(context.server).get('/orders?limit=1').expect(200);

    expect(bodyOf<OrderView>(found).id).toBe(first.id);
    expect(bodyOf<Page<OrderView>>(page)).toEqual({
      data: [expect.objectContaining({ id: second.id })],
      meta: { page: 1, limit: 1, total: 2, totalPages: 2 },
    });
  });

  it('returns 404 for an unknown order and 400 for an invalid id', async () => {
    await api(context.server)
      .get('/orders/3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60')
      .expect(404);
    await api(context.server).get('/orders/abc').expect(400);
  });
});
