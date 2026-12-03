import { ErrorResponseView } from '../src/common/views/error-response.view';
import { ProductView } from '../src/modules/products/views/product.view';
import { HealthView } from '../src/modules/health/views/health.view';
import {
  anonymous,
  api,
  bodyOf,
  closeTestApp,
  createTestApp,
  resetDatabase,
  TestContext,
} from './helpers/test-app';

describe('API (e2e)', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(context.dataSource);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  it('GET /health reports the database as up without an API key', async () => {
    const response = await anonymous(context.server).get('/health').expect(200);

    expect(bodyOf<HealthView>(response)).toEqual(
      expect.objectContaining({ status: 'ok', database: 'up' }),
    );
  });

  it('rejects protected routes without a valid API key', async () => {
    const missing = await anonymous(context.server).get('/orders').expect(401);
    await anonymous(context.server)
      .get('/orders')
      .set('x-api-key', 'wrong-key')
      .expect(401);

    expect(bodyOf<ErrorResponseView>(missing)).toEqual({
      statusCode: 401,
      error: 'Não autenticado',
      message: 'Chave de API ausente ou inválida. Envie o header x-api-key.',
      path: '/api/v1/orders',
      timestamp: expect.any(String) as string,
    });
  });

  it('keeps the catalog reads public', async () => {
    await anonymous(context.server).get('/products').expect(200);
  });

  it('creates a product only with the API key', async () => {
    const product = {
      name: 'Mouse Sem Fio',
      description: 'Ergonômico.',
      priceCents: 12990,
      stock: 7,
    };

    await anonymous(context.server).post('/products').send(product).expect(401);
    const response = await api(context.server)
      .post('/products')
      .send(product)
      .expect(201);

    expect(bodyOf<ProductView>(response)).toEqual(
      expect.objectContaining({ ...product, active: true }),
    );
  });

  it('answers unknown routes with the standard error format', async () => {
    const response = await api(context.server).get('/nope').expect(404);

    expect(bodyOf<ErrorResponseView>(response)).toEqual(
      expect.objectContaining({
        statusCode: 404,
        error: 'Não encontrado',
        path: '/api/v1/nope',
      }),
    );
  });

  it('rejects malformed JSON with 400 and no stack trace', async () => {
    const response = await api(context.server)
      .post('/orders')
      .set('Content-Type', 'application/json')
      .send('{"customerName": ')
      .expect(400);

    expect(JSON.stringify(response.body)).not.toMatch(/at \w+ \(|node_modules/);
  });

  it('sends security headers and a request id', async () => {
    const response = await anonymous(context.server)
      .get('/health')
      .set('x-request-id', 'trace-123')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('trace-123');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
