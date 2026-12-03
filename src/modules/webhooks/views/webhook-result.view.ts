import { ApiProperty } from '@nestjs/swagger';
import { WebhookEventOutcome } from '../models/webhook-event-outcome.enum';

export enum WebhookDeliveryStatus {
  Processed = 'processed',
  Duplicate = 'duplicate',
}

export class WebhookResultView {
  @ApiProperty({
    description: 'Identificador do evento recebido.',
    example: 'evt_7f3a9c2e1b4d',
  })
  eventId!: string;

  @ApiProperty({
    description:
      'processed: evento recebido pela primeira vez. duplicate: evento já recebido antes; nada foi reprocessado.',
    enum: WebhookDeliveryStatus,
    enumName: 'WebhookDeliveryStatus',
    example: WebhookDeliveryStatus.Processed,
  })
  status!: WebhookDeliveryStatus;

  @ApiProperty({
    description: [
      'Efeito do evento no pagamento (em duplicatas, o efeito do primeiro recebimento):',
      '- applied: o novo status era uma transição válida e foi aplicado;',
      '- unchanged: o pagamento já estava nesse status;',
      '- ignored: transição inválida a partir do status atual; o pagamento não muda.',
    ].join('\n'),
    enum: WebhookEventOutcome,
    enumName: 'WebhookEventOutcome',
    example: WebhookEventOutcome.Applied,
  })
  outcome!: WebhookEventOutcome;
}
