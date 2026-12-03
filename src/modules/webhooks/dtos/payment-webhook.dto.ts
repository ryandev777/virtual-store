import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ValidationMessage } from '../../../common/validation/validation-messages';
import { GATEWAY_STATUSES } from '../../../integrations/payment-gateway/gateway-payment.mapper';
import { WebhookEventType } from '../models/webhook-event-type.enum';

const MAX_IDENTIFIER_LENGTH = 255;

export class PaymentWebhookDto {
  @ApiProperty({
    description:
      'Identificador único do evento no gateway. Eventos repetidos com o mesmo eventId não são reprocessados.',
    maxLength: MAX_IDENTIFIER_LENGTH,
    example: 'evt_7f3a9c2e1b4d',
  })
  @MaxLength(MAX_IDENTIFIER_LENGTH, { message: ValidationMessage.MAX_LENGTH })
  @IsNotEmpty({ message: ValidationMessage.NOT_EMPTY })
  @IsString({ message: ValidationMessage.STRING })
  eventId!: string;

  @ApiProperty({
    description: 'Tipo do evento.',
    enum: WebhookEventType,
    enumName: 'WebhookEventType',
    example: WebhookEventType.PaymentStatusChanged,
  })
  @IsEnum(WebhookEventType, { message: ValidationMessage.ENUM })
  type!: WebhookEventType;

  @ApiProperty({
    description: 'Identificador do pagamento no gateway (externalId).',
    maxLength: MAX_IDENTIFIER_LENGTH,
    example: 'payments_b6b9acf89e72e2ef',
  })
  @MaxLength(MAX_IDENTIFIER_LENGTH, { message: ValidationMessage.MAX_LENGTH })
  @IsNotEmpty({ message: ValidationMessage.NOT_EMPTY })
  @IsString({ message: ValidationMessage.STRING })
  paymentId!: string;

  @ApiProperty({
    description:
      'Novo status no vocabulário do gateway (ex.: cancelled é convertido para canceled).',
    enum: GATEWAY_STATUSES,
    example: 'approved',
  })
  @IsIn(GATEWAY_STATUSES, { message: ValidationMessage.IN })
  status!: string;

  @ApiPropertyOptional({
    description: 'Momento em que o evento ocorreu no gateway (ISO 8601).',
    format: 'date-time',
    example: '2026-12-04T15:30:00.000Z',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: ValidationMessage.ISO_DATE })
  occurredAt?: string;
}
