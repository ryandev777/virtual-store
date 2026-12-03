import { PaymentStatus } from '../../modules/payments/models/payment-status.enum';
import { decimalToCents } from './money';
import { GatewayPayment } from './payment-gateway.interface';
import { PaymentGatewayException } from './payment-gateway.exception';

const STATUS_FROM_GATEWAY: Readonly<Record<string, PaymentStatus>> = {
  pending: PaymentStatus.Pending,
  approved: PaymentStatus.Approved,
  captured: PaymentStatus.Approved,
  confirmed: PaymentStatus.Approved,
  declined: PaymentStatus.Declined,
  failed: PaymentStatus.Failed,
  cancelled: PaymentStatus.Canceled,
  canceled: PaymentStatus.Canceled,
  refunded: PaymentStatus.Refunded,
  expired: PaymentStatus.Expired,
};

export const GATEWAY_STATUSES = Object.keys(STATUS_FROM_GATEWAY);

export function paymentStatusFromGateway(
  gatewayStatus: string,
): PaymentStatus | undefined {
  return Object.hasOwn(STATUS_FROM_GATEWAY, gatewayStatus)
    ? STATUS_FROM_GATEWAY[gatewayStatus]
    : undefined;
}

interface RawGatewayPayment extends Record<string, unknown> {
  id: string;
  status: string;
}

export function toGatewayPayment(data: unknown): GatewayPayment {
  if (!isRawGatewayPayment(data)) {
    throw PaymentGatewayException.rejected(
      'Resposta do gateway em formato inesperado.',
    );
  }

  const status = paymentStatusFromGateway(data.status);
  if (!status) {
    throw PaymentGatewayException.rejected(
      `Status desconhecido retornado pelo gateway: ${data.status}.`,
    );
  }

  return {
    externalId: data.id,
    status,
    pixCode: typeof data.pix_code === 'string' ? data.pix_code : null,
    amountCents:
      typeof data.amount === 'number' ? decimalToCents(data.amount) : null,
    raw: data,
  };
}

function isRawGatewayPayment(data: unknown): data is RawGatewayPayment {
  return (
    typeof data === 'object' &&
    data !== null &&
    'id' in data &&
    typeof data.id === 'string' &&
    'status' in data &&
    typeof data.status === 'string'
  );
}
