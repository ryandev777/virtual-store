import { ApiProperty } from '@nestjs/swagger';
import { PageViewOf } from '../../../common/views/page.view';
import { PaymentMethod } from '../models/payment-method.enum';
import { PaymentStatus } from '../models/payment-status.enum';
import { Payment } from '../models/payment.entity';

export class PaymentView {
  @ApiProperty({
    description: 'Identificador do pagamento.',
    format: 'uuid',
    example: 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f',
  })
  id!: string;

  @ApiProperty({
    description: 'Identificador do pedido pago.',
    format: 'uuid',
    example: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e',
  })
  orderId!: string;

  @ApiProperty({
    description:
      'Identificador do pagamento no gateway. Nulo enquanto o gateway não confirmar o registro.',
    nullable: true,
    type: String,
    example: 'payments_b6b9acf89e72e2ef',
  })
  externalId!: string | null;

  @ApiProperty({
    description: 'Valor em centavos, igual ao total do pedido.',
    example: 17970,
  })
  amountCents!: number;

  @ApiProperty({ description: 'Moeda (ISO 4217).', example: 'BRL' })
  currency!: string;

  @ApiProperty({
    description: 'Meio de pagamento.',
    enum: PaymentMethod,
    enumName: 'PaymentMethod',
    example: PaymentMethod.Pix,
  })
  method!: PaymentMethod;

  @ApiProperty({
    description: 'Status do pagamento.',
    enum: PaymentStatus,
    enumName: 'PaymentStatus',
    example: PaymentStatus.Pending,
  })
  status!: PaymentStatus;

  @ApiProperty({
    description:
      'Código pix (copia e cola). Presente apenas em pagamentos pix.',
    nullable: true,
    type: String,
    example: 'SIMULATED_PIX_NOT_PAYABLE_payments_b6b9acf89e72e2ef',
  })
  pixCode!: string | null;

  @ApiProperty({
    description: 'Motivo da falha ou recusa, quando houver.',
    nullable: true,
    type: String,
    example: null,
  })
  failureReason!: string | null;

  @ApiProperty({
    description: 'Data de criação.',
    example: '2026-12-04T15:30:00.000Z',
  })
  createdAt!: Date;

  @ApiProperty({
    description: 'Data da última atualização.',
    example: '2026-12-04T15:30:01.000Z',
  })
  updatedAt!: Date;

  static fromEntity(payment: Payment): PaymentView {
    return {
      id: payment.id,
      orderId: payment.orderId,
      externalId: payment.externalId,
      amountCents: payment.amountCents,
      currency: payment.currency,
      method: payment.method,
      status: payment.status,
      pixCode: payment.pixCode,
      failureReason: payment.failureReason,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }
}

export class PaymentPageView extends PageViewOf(PaymentView) {}
