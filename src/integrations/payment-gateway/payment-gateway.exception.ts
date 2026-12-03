import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';

const CLIENT_MESSAGES = {
  [HttpStatus.BAD_GATEWAY]:
    'O gateway de pagamento recusou ou não conseguiu processar a operação.',
  [HttpStatus.SERVICE_UNAVAILABLE]:
    'O gateway de pagamento está indisponível no momento. Tente novamente em instantes.',
  [HttpStatus.GATEWAY_TIMEOUT]:
    'O gateway de pagamento não respondeu dentro do tempo limite.',
} as const;

type GatewayFailureStatus = keyof typeof CLIENT_MESSAGES;

export class PaymentGatewayException extends ApiException {
  private constructor(
    status: GatewayFailureStatus,
    readonly failureReason: string,
  ) {
    super(CLIENT_MESSAGES[status], status);
  }

  static rejected(failureReason: string): PaymentGatewayException {
    return new PaymentGatewayException(HttpStatus.BAD_GATEWAY, failureReason);
  }

  static unavailable(failureReason: string): PaymentGatewayException {
    return new PaymentGatewayException(
      HttpStatus.SERVICE_UNAVAILABLE,
      failureReason,
    );
  }

  static timeout(failureReason: string): PaymentGatewayException {
    return new PaymentGatewayException(
      HttpStatus.GATEWAY_TIMEOUT,
      failureReason,
    );
  }
}
