import { config } from 'dotenv';
import {
  TEST_API_KEY,
  TEST_DATABASE_SUFFIX,
  TEST_GATEWAY_BASE_PATH,
  TEST_GATEWAY_MAX_RETRIES,
  TEST_GATEWAY_ORIGIN,
  TEST_GATEWAY_TIMEOUT_MS,
  TEST_GATEWAY_TOKEN,
  TEST_WEBHOOK_SECRET,
} from './helpers/test-env';

config({ quiet: true });

const databaseName = process.env.DB_NAME ?? 'virtual_store';

Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_NAME: databaseName.endsWith(TEST_DATABASE_SUFFIX)
    ? databaseName
    : `${databaseName}${TEST_DATABASE_SUFFIX}`,
  API_KEY: TEST_API_KEY,
  WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
  GATEWAY_BASE_URL: `${TEST_GATEWAY_ORIGIN}${TEST_GATEWAY_BASE_PATH}`,
  GATEWAY_TOKEN: TEST_GATEWAY_TOKEN,
  GATEWAY_TIMEOUT_MS: String(TEST_GATEWAY_TIMEOUT_MS),
  GATEWAY_MAX_RETRIES: String(TEST_GATEWAY_MAX_RETRIES),
  GATEWAY_RETRY_DELAY_MS: '0',
  THROTTLE_LIMIT: '100000',
  LOG_LEVEL: 'silent',
  LOG_FORMAT: 'json',
  CORS_ORIGINS: '*',
  TRUST_PROXY: 'false',
});
