import {
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
} from '@nestjs/common';
import { Request } from 'express';
import { ApiException } from '../exceptions/api.exception';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,255}$/;

export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const key = context
      .switchToHttp()
      .getRequest<Request>()
      .header(IDEMPOTENCY_KEY_HEADER);

    if (!key) {
      throw new ApiException(
        `O header '${IDEMPOTENCY_KEY_HEADER}' é obrigatório.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
      throw new ApiException(
        `O header '${IDEMPOTENCY_KEY_HEADER}' deve ter de 8 a 255 caracteres, usando apenas letras, números, '-', '_', '.' ou ':'.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return key;
  },
);
