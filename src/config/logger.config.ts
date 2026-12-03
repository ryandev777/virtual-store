import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ConfigService } from '@nestjs/config';
import type { Params } from 'nestjs-pino';
import type { LevelWithSilent } from 'pino';
import { API_KEY_HEADER } from '../common/auth/api-key.constants';
import { WEBHOOK_SIGNATURE_HEADER } from '../modules/webhooks/guards/webhook-signature';
import {
  EnvironmentVariables,
  LogFormat,
  NodeEnvironment,
} from './environment';
import { SWAGGER_PATH } from './swagger.config';

export const REQUEST_ID_HEADER = 'x-request-id';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,100}$/;
const MIN_SERVER_ERROR_STATUS = 500;
const MIN_CLIENT_ERROR_STATUS = 400;

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  `req.headers["${API_KEY_HEADER}"]`,
  `req.headers["${WEBHOOK_SIGNATURE_HEADER}"]`,
  'res.headers["set-cookie"]',
];

interface SerializedRequest {
  id: string | number;
  method: string;
  url: string;
}

interface SerializedResponse {
  statusCode: number;
}

export function buildLoggerParams(
  config: ConfigService<EnvironmentVariables, true>,
): Params {
  const isTest =
    config.get('NODE_ENV', { infer: true }) === NodeEnvironment.Test;
  const isPretty =
    config.get('LOG_FORMAT', { infer: true }) === LogFormat.Pretty;

  return {
    pinoHttp: {
      level: isTest ? 'silent' : config.get('LOG_LEVEL', { infer: true }),
      transport: isPretty
        ? {
            target: 'pino-pretty',
            options: {
              singleLine: true,
              translateTime: 'SYS:HH:MM:ss.l',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
      redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
      genReqId: resolveRequestId,
      customLogLevel: resolveLogLevel,
      autoLogging: {
        ignore: (request) =>
          request.url?.startsWith(`/${SWAGGER_PATH}`) ?? false,
      },
      serializers: {
        req: (request: SerializedRequest) => ({
          id: request.id,
          method: request.method,
          url: request.url,
        }),
        res: (response: SerializedResponse) => ({
          statusCode: response.statusCode,
        }),
      },
    },
  };
}

function resolveRequestId(
  request: IncomingMessage,
  response: ServerResponse,
): string {
  const incoming = request.headers[REQUEST_ID_HEADER];
  const requestId =
    typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
      ? incoming
      : randomUUID();
  response.setHeader(REQUEST_ID_HEADER, requestId);
  return requestId;
}

function resolveLogLevel(
  _request: IncomingMessage,
  response: ServerResponse,
  error?: Error,
): LevelWithSilent {
  if (error || response.statusCode >= MIN_SERVER_ERROR_STATUS) {
    return 'error';
  }
  if (response.statusCode >= MIN_CLIENT_ERROR_STATUS) {
    return 'warn';
  }
  return 'info';
}
