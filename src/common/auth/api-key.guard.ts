import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { EnvironmentVariables } from '../../config/environment';
import { ApiException } from '../exceptions/api.exception';
import { secureCompare } from '../utils/secure-compare';
import { API_KEY_HEADER, IS_PUBLIC_ROUTE } from './api-key.constants';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly apiKey: string;

  constructor(
    private readonly reflector: Reflector,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.apiKey = config.get('API_KEY', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    if (this.isPublicRoute(context)) {
      return true;
    }

    const receivedKey = context
      .switchToHttp()
      .getRequest<Request>()
      .header(API_KEY_HEADER);

    if (!receivedKey || !secureCompare(receivedKey, this.apiKey)) {
      throw new ApiException(
        `Chave de API ausente ou inválida. Envie o header ${API_KEY_HEADER}.`,
        HttpStatus.UNAUTHORIZED,
      );
    }
    return true;
  }

  private isPublicRoute(context: ExecutionContext): boolean {
    return this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
  }
}
