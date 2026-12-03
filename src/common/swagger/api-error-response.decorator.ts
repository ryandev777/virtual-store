import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import {
  defaultErrorMessageFor,
  errorTitleFor,
} from '../exceptions/http-error-messages';
import { ErrorResponseView } from '../views/error-response.view';

const EXAMPLE_TIMESTAMP = '2026-12-04T15:30:00.000Z';

export interface ErrorResponseDoc {
  status: HttpStatus;
  description: string;
  message?: string | string[];
  path?: string;
}

export function ApiErrorResponse(
  doc: ErrorResponseDoc,
): MethodDecorator & ClassDecorator {
  return ApiResponse({
    status: doc.status,
    description: doc.description,
    type: ErrorResponseView,
    example: {
      statusCode: doc.status,
      error: errorTitleFor(doc.status),
      message: doc.message ?? defaultErrorMessageFor(doc.status),
      path: doc.path ?? '/api/v1',
      timestamp: EXAMPLE_TIMESTAMP,
    },
  });
}

export function ApiErrorResponses(
  ...docs: ErrorResponseDoc[]
): MethodDecorator & ClassDecorator {
  return applyDecorators(...docs.map((doc) => ApiErrorResponse(doc)));
}

export function ApiCommonErrorResponses(): ClassDecorator & MethodDecorator {
  return ApiErrorResponses(
    {
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Limite de requisições por minuto excedido.',
    },
    {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Erro inesperado no servidor.',
    },
  );
}
