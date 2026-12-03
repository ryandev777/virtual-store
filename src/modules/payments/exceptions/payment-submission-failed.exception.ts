import { ApiException } from '../../../common/exceptions/api.exception';
import { PaymentGatewayException } from '../../../integrations/payment-gateway/payment-gateway.exception';

export class PaymentSubmissionFailedException extends ApiException {
  constructor(paymentId: string, cause: PaymentGatewayException) {
    super(
      `${cause.message} O pagamento ${paymentId} foi registrado com status 'failed' e pode ser reenviado.`,
      cause.getStatus(),
    );
  }
}
