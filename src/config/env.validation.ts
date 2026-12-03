import Joi from 'joi';
import { EnvironmentVariables, NodeEnvironment } from './environment';

const MIN_SECRET_LENGTH = 32;

export const envValidationSchema = Joi.object<EnvironmentVariables, true>({
  NODE_ENV: Joi.string()
    .valid(...Object.values(NodeEnvironment))
    .default(NodeEnvironment.Development),
  APP_PORT: Joi.number().port().default(3000),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  CORS_ORIGINS: Joi.string().default('*'),
  THROTTLE_TTL_MS: Joi.number().integer().min(1000).default(60000),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(100),
  API_KEY: Joi.string().min(MIN_SECRET_LENGTH).required(),
  WEBHOOK_SECRET: Joi.string().min(MIN_SECRET_LENGTH).required(),
  DB_HOST: Joi.string().hostname().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
  GATEWAY_BASE_URL: Joi.string()
    .uri({ scheme: ['https', 'http'] })
    .default('https://www.juntosefaz.com.br/gateway/api/v1'),
  GATEWAY_TOKEN: Joi.string().required(),
  GATEWAY_TIMEOUT_MS: Joi.number().integer().min(100).default(5000),
  GATEWAY_MAX_RETRIES: Joi.number().integer().min(0).max(5).default(2),
  GATEWAY_RETRY_DELAY_MS: Joi.number().integer().min(0).default(300),
});
