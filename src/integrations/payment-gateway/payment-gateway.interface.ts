import { PaymentMethod } from '../../modules/payments/models/payment-method.enum';
import { PaymentStatus } from '../../modules/payments/models/payment-status.enum';

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export enum SimulatedPaymentStatus {
  Approved = 'approved',
  Declined = 'declined',
  Failed = 'failed',
  Pending = 'pending',
}

export interface CreateGatewayPaymentInput {
  reference: string;
  amountCents: number;
  currency: string;
  method: PaymentMethod;
  description: string;
  metadata: Record<string, string>;
  simulatedStatus?: SimulatedPaymentStatus;
}

export interface GatewayPayment {
  externalId: string;
  status: PaymentStatus;
  pixCode: string | null;
  amountCents: number | null;
  raw: Record<string, unknown>;
}

export interface PaymentGateway {
  createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPayment>;
  getPayment(externalId: string): Promise<GatewayPayment>;
  cancelPayment(externalId: string): Promise<GatewayPayment>;
  refundPayment(externalId: string): Promise<GatewayPayment>;
  retryPayment(externalId: string): Promise<GatewayPayment>;
}
