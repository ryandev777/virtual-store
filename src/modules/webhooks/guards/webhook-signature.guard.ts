import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  RawBodyRequest,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ApiException } from '../../../common/exceptions/api.exception';
import { secureCompare } from '../../../common/utils/secure-compare';
import { EnvironmentVariables } from '../../../config/environment';
import {
  signWebhookPayload,
  WEBHOOK_SIGNATURE_HEADER,
} from './webhook-signature';

export const INVALID_WEBHOOK_SIGNATURE_MESSAGE = `Assinatura do webhook ausente ou inválida. Envie o header ${WEBHOOK_SIGNATURE_HEADER} com o HMAC-SHA256 do corpo.`;

@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  private readonly secret: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.secret = config.get('WEBHOOK_SECRET', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();
    const signature = request.header(WEBHOOK_SIGNATURE_HEADER);
    const rawBody = request.rawBody;

    if (
      !signature ||
      !rawBody ||
      !secureCompare(signature, signWebhookPayload(rawBody, this.secret))
    ) {
      throw new ApiException(
        INVALID_WEBHOOK_SIGNATURE_MESSAGE,
        HttpStatus.UNAUTHORIZED,
      );
    }
    return true;
  }
}
