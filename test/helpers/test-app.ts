import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import nock from 'nock';
import request, { Response } from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { API_KEY_HEADER } from '../../src/common/auth/api-key.constants';
import { TEST_API_KEY, TEST_DATABASE_SUFFIX } from './test-env';

const API_PREFIX = '/api/v1';
const TABLES = [
  'webhook_events',
  'payment_events',
  'payments',
  'order_items',
  'orders',
  'products',
];

export interface TestContext {
  app: NestExpressApplication;
  dataSource: DataSource;
  server: App;
}

export async function createTestApp(): Promise<TestContext> {
  nock.disableNetConnect();
  nock.enableNetConnect(/(127\.0\.0\.1|localhost)/);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    rawBody: true,
    logger: false,
  });
  configureApp(app);
  await app.init();

  const dataSource = app.get(DataSource);
  await dataSource.runMigrations();
  return { app, dataSource, server: app.getHttpServer() as App };
}

export async function closeTestApp(context: TestContext): Promise<void> {
  await context.app.close();
  nock.cleanAll();
  nock.enableNetConnect();
}

export async function resetDatabase(dataSource: DataSource): Promise<void> {
  const databaseName = String(dataSource.options.database);
  if (!databaseName.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(`Refusing to truncate non-test database ${databaseName}`);
  }
  await dataSource.query(
    `TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`,
  );
}

export function api(server: App): {
  get: (path: string) => request.Test;
  post: (path: string) => request.Test;
} {
  const agent = request(server);
  return {
    get: (path) =>
      agent.get(`${API_PREFIX}${path}`).set(API_KEY_HEADER, TEST_API_KEY),
    post: (path) =>
      agent.post(`${API_PREFIX}${path}`).set(API_KEY_HEADER, TEST_API_KEY),
  };
}

export function anonymous(server: App): {
  get: (path: string) => request.Test;
  post: (path: string) => request.Test;
} {
  const agent = request(server);
  return {
    get: (path) => agent.get(`${API_PREFIX}${path}`),
    post: (path) => agent.post(`${API_PREFIX}${path}`),
  };
}

export function bodyOf<T>(response: Response): T {
  return response.body as T;
}
