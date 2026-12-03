import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiException } from '../exceptions/api.exception';
import {
  defaultErrorMessageFor,
  errorTitleFor,
} from '../exceptions/http-error-messages';
import { ErrorResponseView } from '../views/error-response.view';

const MIN_SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;

interface ExposedClientError extends Error {
  status: number;
  expose: true;
}

function isExposedClientError(
  exception: unknown,
): exception is ExposedClientError {
  return (
    exception instanceof Error &&
    'expose' in exception &&
    exception.expose === true &&
    'status' in exception &&
    typeof exception.status === 'number' &&
    exception.status >= 400 &&
    exception.status < 500
  );
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const statusCode = this.resolveStatus(exception);

    if (statusCode >= MIN_SERVER_ERROR_STATUS) {
      this.logServerError(exception, request, statusCode);
    }

    const body: ErrorResponseView = {
      statusCode,
      error: errorTitleFor(statusCode),
      message: this.resolveMessage(exception, statusCode),
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(body);
  }

  private resolveStatus(exception: unknown): number {
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    if (isExposedClientError(exception)) {
      return exception.status;
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private resolveMessage(
    exception: unknown,
    statusCode: number,
  ): string | string[] {
    return exception instanceof ApiException
      ? exception.details
      : defaultErrorMessageFor(statusCode);
  }

  private logServerError(
    exception: unknown,
    request: Request,
    statusCode: number,
  ): void {
    const error = exception instanceof Error ? exception : undefined;
    this.logger.error(
      {
        statusCode,
        method: request.method,
        path: request.originalUrl,
        errorName: error?.name,
        errorMessage: error?.message,
      },
      error?.stack,
    );
  }
}
