import { HttpStatus } from '@nestjs/common';
import { PaymentStatus } from '../../modules/payments/models/payment-status.enum';
import {
  paymentStatusFromGateway,
  toGatewayPayment,
} from './gateway-payment.mapper';
import { PaymentGatewayException } from './payment-gateway.exception';

describe('gateway payment mapper', () => {
  it.each([
    ['pending', PaymentStatus.Pending],
    ['approved', PaymentStatus.Approved],
    ['captured', PaymentStatus.Approved],
    ['confirmed', PaymentStatus.Approved],
    ['declined', PaymentStatus.Declined],
    ['failed', PaymentStatus.Failed],
    ['cancelled', PaymentStatus.Canceled],
    ['canceled', PaymentStatus.Canceled],
    ['refunded', PaymentStatus.Refunded],
    ['expired', PaymentStatus.Expired],
  ])('translates gateway status %s to %s', (gatewayStatus, expected) => {
    expect(paymentStatusFromGateway(gatewayStatus)).toBe(expected);
  });

  it.each(['paid', 'APPROVED', '', 'constructor', 'toString', '__proto__'])(
    'does not recognize %p',
    (gatewayStatus) => {
      expect(paymentStatusFromGateway(gatewayStatus)).toBeUndefined();
    },
  );

  it('maps a gateway response to the internal model', () => {
    const raw = {
      id: 'payments_abc',
      status: 'cancelled',
      amount: 179.7,
      pix_code: 'PIX123',
    };

    expect(toGatewayPayment(raw)).toEqual({
      externalId: 'payments_abc',
      status: PaymentStatus.Canceled,
      pixCode: 'PIX123',
      amountCents: 17970,
      raw,
    });
  });

  it('tolerates a response without amount and pix code', () => {
    expect(toGatewayPayment({ id: 'payments_abc', status: 'pending' })).toEqual(
      expect.objectContaining({ pixCode: null, amountCents: null }),
    );
  });

  it.each([
    ['null', null],
    ['a string', 'ok'],
    ['missing id', { status: 'pending' }],
    ['numeric status', { id: 'payments_abc', status: 1 }],
    ['unknown status', { id: 'payments_abc', status: 'paid' }],
    ['inherited key as status', { id: 'payments_abc', status: 'constructor' }],
  ])('rejects %s with 502', (_label, data) => {
    let thrown: unknown;
    try {
      toGatewayPayment(data);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(PaymentGatewayException);
    expect((thrown as PaymentGatewayException).getStatus()).toBe(
      HttpStatus.BAD_GATEWAY,
    );
  });
});
