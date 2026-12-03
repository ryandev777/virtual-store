import { ApiProperty } from '@nestjs/swagger';
import { PaymentStatus } from '../models/payment-status.enum';
import { PaymentView } from './payment.view';

export enum SyncOutcome {
  Updated = 'updated',
  Unchanged = 'unchanged',
  Ignored = 'ignored',
}

export class PaymentSyncView {
  @ApiProperty({
    description: [
      'Resultado da reconciliação:',
      '- updated: o status do gateway era uma transição válida e foi aplicado;',
      '- unchanged: o gateway informa o mesmo status já registrado;',
      '- ignored: o gateway informa um status que não é uma transição válida a partir do status atual. A API é a fonte da verdade e mantém o status registrado.',
    ].join('\n'),
    enum: SyncOutcome,
    enumName: 'SyncOutcome',
    example: SyncOutcome.Ignored,
  })
  outcome!: SyncOutcome;

  @ApiProperty({
    description: 'Status informado pelo gateway na consulta.',
    enum: PaymentStatus,
    enumName: 'PaymentStatus',
    example: PaymentStatus.Pending,
  })
  gatewayStatus!: PaymentStatus;

  @ApiProperty({
    description: 'Pagamento após a reconciliação.',
    type: PaymentView,
  })
  payment!: PaymentView;
}
