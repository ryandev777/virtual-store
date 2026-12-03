import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto';
import { ValidationMessage } from '../../../common/validation/validation-messages';
import { OrderStatus } from '../models/order-status.enum';

export class ListOrdersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtra pelo status do pedido.',
    enum: OrderStatus,
    enumName: 'OrderStatus',
    example: OrderStatus.PendingPayment,
  })
  @IsOptional()
  @IsEnum(OrderStatus, { message: ValidationMessage.ENUM })
  status?: OrderStatus;
}
