import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto';
import { ValidationMessage } from '../../../common/validation/validation-messages';
import { PaymentMethod } from '../models/payment-method.enum';
import { PaymentStatus } from '../models/payment-status.enum';

export class ListPaymentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtra pelo status do pagamento.',
    enum: PaymentStatus,
    enumName: 'PaymentStatus',
    example: PaymentStatus.Approved,
  })
  @IsOptional()
  @IsEnum(PaymentStatus, { message: ValidationMessage.ENUM })
  status?: PaymentStatus;

  @ApiPropertyOptional({
    description: 'Filtra pelo meio de pagamento.',
    enum: PaymentMethod,
    enumName: 'PaymentMethod',
    example: PaymentMethod.Pix,
  })
  @IsOptional()
  @IsEnum(PaymentMethod, { message: ValidationMessage.ENUM })
  method?: PaymentMethod;

  @ApiPropertyOptional({
    description: 'Filtra pelos pagamentos de um pedido.',
    format: 'uuid',
    example: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e',
  })
  @IsOptional()
  @IsUUID(undefined, { message: ValidationMessage.UUID })
  orderId?: string;

  @ApiPropertyOptional({
    description:
      'Criados a partir deste instante, inclusive (ISO 8601). Ex.: 2026-12-01T00:00:00-03:00.',
    format: 'date-time',
    example: '2026-12-01T00:00:00-03:00',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: ValidationMessage.ISO_DATE })
  createdFrom?: string;

  @ApiPropertyOptional({
    description:
      'Criados até este instante, inclusive (ISO 8601). Ex.: 2026-12-04T23:59:59-03:00.',
    format: 'date-time',
    example: '2026-12-04T23:59:59-03:00',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: ValidationMessage.ISO_DATE })
  createdTo?: string;
}
