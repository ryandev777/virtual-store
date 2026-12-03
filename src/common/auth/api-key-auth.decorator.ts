import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';
import { ApiErrorResponse } from '../swagger/api-error-response.decorator';
import {
  API_KEY_HEADER,
  API_KEY_SECURITY_NAME,
  INVALID_API_KEY_MESSAGE,
} from './api-key.constants';

export function ApiKeyAuth(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiSecurity(API_KEY_SECURITY_NAME),
    ApiErrorResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: `Header ${API_KEY_HEADER} ausente ou inválido.`,
      message: INVALID_API_KEY_MESSAGE,
    }),
  );
}
