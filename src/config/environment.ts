export enum NodeEnvironment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export enum LogFormat {
  Json = 'json',
  Pretty = 'pretty',
}

export interface DatabaseVariables {
  DB_HOST: string;
  DB_PORT: number;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_NAME: string;
}

export interface EnvironmentVariables extends DatabaseVariables {
  NODE_ENV: NodeEnvironment;
  APP_PORT: number;
  LOG_LEVEL: string;
  LOG_FORMAT: LogFormat;
  CORS_ORIGINS: string;
  TRUST_PROXY: boolean;
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  API_KEY: string;
  WEBHOOK_SECRET: string;
  GATEWAY_BASE_URL: string;
  GATEWAY_TOKEN: string;
  GATEWAY_TIMEOUT_MS: number;
  GATEWAY_MAX_RETRIES: number;
  GATEWAY_RETRY_DELAY_MS: number;
}
