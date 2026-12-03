import { createHmac, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Product } from '../../src/modules/products/models/product.entity';
import { OrderView } from '../../src/modules/orders/views/order.view';
import { api, bodyOf } from './test-app';
import { TEST_WEBHOOK_SECRET } from './test-env';

export interface CatalogFixture {
  keyboard: Product;
  mug: Product;
  soldOut: Product;
  inactive: Product;
}

export async function seedCatalog(
  dataSource: DataSource,
): Promise<CatalogFixture> {
  const products = dataSource.getRepository(Product);
  const [keyboard, mug, soldOut, inactive] = await products.save([
    {
      name: 'Teclado Mecânico',
      description: 'Switches marrons.',
      priceCents: 34990,
      stock: 5,
      active: true,
    },
    {
      name: 'Caneca Térmica',
      description: 'Inox, 350 ml.',
      priceCents: 7990,
      stock: 10,
      active: true,
    },
    {
      name: 'Moletom Edição Limitada',
      description: 'Esgotado.',
      priceCents: 21990,
      stock: 0,
      active: true,
    },
    {
      name: 'Relógio Clássico',
      description: 'Descontinuado.',
      priceCents: 59990,
      stock: 3,
      active: false,
    },
  ]);
  return { keyboard, mug, soldOut, inactive };
}

export async function createOrder(
  server: App,
  items: { productId: string; quantity: number }[],
): Promise<OrderView> {
  const response = await api(server)
    .post('/orders')
    .send({
      customerName: 'Cliente Teste',
      customerEmail: 'cliente@example.com',
      items,
    })
    .expect(201);
  return bodyOf<OrderView>(response);
}

export function payOrder(
  server: App,
  orderId: string,
  body: Record<string, unknown>,
  idempotencyKey: string = randomUUID(),
): request.Test {
  return api(server)
    .post(`/orders/${orderId}/payments`)
    .set('Idempotency-Key', idempotencyKey)
    .send(body);
}

export async function stockOf(
  dataSource: DataSource,
  productId: string,
): Promise<number> {
  const product = await dataSource
    .getRepository(Product)
    .findOneByOrFail({ id: productId });
  return product.stock;
}

export function signedWebhook(
  server: App,
  payload: Record<string, unknown>,
  secret: string = TEST_WEBHOOK_SECRET,
): request.Test {
  const rawBody = JSON.stringify(payload);
  const signature = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return request(server)
    .post('/api/v1/webhooks/payments')
    .set('Content-Type', 'application/json')
    .set('x-webhook-signature', signature)
    .send(rawBody);
}

export function webhookEvent(
  externalId: string,
  status: string,
  eventId: string = `evt_${randomUUID()}`,
): Record<string, unknown> {
  return {
    eventId,
    type: 'payment.status_changed',
    paymentId: externalId,
    status,
  };
}
