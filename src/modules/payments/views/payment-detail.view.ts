import { ApiProperty } from '@nestjs/swagger';
import { PaymentEventSource } from '../models/payment-event-source.enum';
import { PaymentEvent } from '../models/payment-event.entity';
import { PaymentStatus } from '../models/payment-status.enum';
import { Payment } from '../models/payment.entity';
import { PaymentView } from './payment.view';

export class PaymentEventView {
  @ApiProperty({
    description: 'Identificador do evento.',
    format: 'uuid',
    example: 'd4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f70',
  })
  id!: string;

  @ApiProperty({
    description: 'Status anterior. Nulo no evento de criação.',
    enum: PaymentStatus,
    enumName: 'PaymentStatus',
    nullable: true,
    example: PaymentStatus.Pending,
  })
  fromStatus!: PaymentStatus | null;

  @ApiProperty({
    description: 'Novo status.',
    enum: PaymentStatus,
    enumName: 'PaymentStatus',
    example: PaymentStatus.Approved,
  })
  toStatus!: PaymentStatus;

  @ApiProperty({
    description:
      'Origem da mudança: api (ação na API), gateway (resposta do gateway) ou webhook (notificação recebida).',
    enum: PaymentEventSource,
    enumName: 'PaymentEventSource',
    example: PaymentEventSource.Gateway,
  })
  source!: PaymentEventSource;

  @ApiProperty({
    description: 'Dados associados ao evento (ex.: resposta do gateway).',
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: { id: 'payments_b6b9acf89e72e2ef', status: 'approved' },
  })
  payload!: Record<string, unknown> | null;

  @ApiProperty({
    description: 'Data e hora do evento.',
    example: '2026-12-04T15:30:01.000Z',
  })
  createdAt!: Date;

  static fromEntity(event: PaymentEvent): PaymentEventView {
    return {
      id: event.id,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      source: event.source,
      payload: event.payload,
      createdAt: event.createdAt,
    };
  }
}

export class PaymentDetailView extends PaymentView {
  @ApiProperty({
    description: 'Histórico de mudanças de status, em ordem cronológica.',
    type: [PaymentEventView],
  })
  events!: PaymentEventView[];

  static fromEntityWithEvents(payment: Payment): PaymentDetailView {
    return {
      ...PaymentView.fromEntity(payment),
      events: payment.events.map((event) => PaymentEventView.fromEntity(event)),
    };
  }
}
