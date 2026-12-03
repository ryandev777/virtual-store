import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { API_KEY_HEADER } from '../common/auth/api-key.constants';
import {
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENT_REPLAYED_HEADER,
} from '../common/http/idempotency-key.decorator';
import { EnvironmentVariables } from './environment';
import { REQUEST_ID_HEADER } from './logger.config';

const ANY_ORIGIN = '*';
const CORS_PREFLIGHT_MAX_AGE_SECONDS = 600;
const TRUSTED_PROXY_HOPS = 1;

const ALLOWED_HEADERS = [
  'Content-Type',
  API_KEY_HEADER,
  IDEMPOTENCY_KEY_HEADER,
  REQUEST_ID_HEADER,
];

const EXPOSED_HEADERS = [
  IDEMPOTENT_REPLAYED_HEADER,
  REQUEST_ID_HEADER,
  'Retry-After',
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Reset',
];

export function configureHttpSecurity(app: NestExpressApplication): void {
  const config = app.get(ConfigService<EnvironmentVariables, true>);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: null },
      },
    }),
  );

  app.enableCors({
    origin: parseCorsOrigins(config.get('CORS_ORIGINS', { infer: true })),
    methods: ['GET', 'POST'],
    allowedHeaders: ALLOWED_HEADERS,
    exposedHeaders: EXPOSED_HEADERS,
    maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS,
  });

  if (config.get('TRUST_PROXY', { infer: true })) {
    app.set('trust proxy', TRUSTED_PROXY_HOPS);
  }
}

export function parseCorsOrigins(value: string): string | string[] {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return origins.includes(ANY_ORIGIN) ? ANY_ORIGIN : origins;
}
