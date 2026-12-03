import { createHash } from 'node:crypto';
import { CreatePaymentDto } from '../dtos/create-payment.dto';

export function hashPaymentRequest(
  orderId: string,
  dto: CreatePaymentDto,
): string {
  const canonicalRequest = JSON.stringify({
    orderId,
    method: dto.method,
    simulateStatus: dto.simulateStatus ?? null,
  });
  return createHash('sha256').update(canonicalRequest).digest('hex');
}
