import { applyDecorators } from '@nestjs/common';
import { ApiSecurity, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ErrorResponseView } from '../views/error-response.view';
import { API_KEY_SECURITY_NAME } from './api-key.constants';

export function ApiKeyAuth(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiSecurity(API_KEY_SECURITY_NAME),
    ApiUnauthorizedResponse({
      description: 'Header x-api-key ausente ou inválido.',
      type: ErrorResponseView,
      example: {
        statusCode: 401,
        error: 'Não autenticado',
        message: 'Chave de API ausente ou inválida. Envie o header x-api-key.',
        path: '/api/v1/orders',
        timestamp: '2026-12-04T15:30:00.000Z',
      },
    }),
  );
}
