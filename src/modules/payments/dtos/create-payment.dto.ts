import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { ValidationMessage } from '../../../common/validation/validation-messages';
import { SimulatedPaymentStatus } from '../../../integrations/payment-gateway/payment-gateway.interface';
import { PaymentMethod } from '../models/payment-method.enum';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'Meio de pagamento.',
    enum: PaymentMethod,
    enumName: 'PaymentMethod',
    example: PaymentMethod.Pix,
  })
  @IsEnum(PaymentMethod, { message: ValidationMessage.ENUM })
  method!: PaymentMethod;

  @ApiPropertyOptional({
    description:
      'Somente fora de produção. Resultado que o gateway de staging deve simular. Sem o campo, o pagamento fica pending.',
    enum: SimulatedPaymentStatus,
    enumName: 'SimulatedPaymentStatus',
    example: SimulatedPaymentStatus.Approved,
  })
  @IsOptional()
  @IsEnum(SimulatedPaymentStatus, { message: ValidationMessage.ENUM })
  simulateStatus?: SimulatedPaymentStatus;
}
