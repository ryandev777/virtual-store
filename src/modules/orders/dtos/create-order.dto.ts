import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../../common/validation/transformers';
import { ValidationMessage } from '../../../common/validation/validation-messages';

export const MAX_ITEM_QUANTITY = 100;
export const MAX_ORDER_ITEMS = 50;

export class CreateOrderItemDto {
  @ApiProperty({
    description: 'Identificador (UUID) do produto.',
    format: 'uuid',
    example: '3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60',
  })
  @IsUUID(undefined, { message: ValidationMessage.UUID })
  productId!: string;

  @ApiProperty({
    description: 'Quantidade do produto.',
    minimum: 1,
    maximum: MAX_ITEM_QUANTITY,
    example: 2,
  })
  @Min(1, { message: ValidationMessage.MIN })
  @Max(MAX_ITEM_QUANTITY, { message: ValidationMessage.MAX })
  @IsInt({ message: ValidationMessage.INTEGER })
  quantity!: number;
}

export class CreateOrderDto {
  @ApiProperty({
    description: 'Nome do cliente.',
    minLength: 2,
    maxLength: 120,
    example: 'Maria Silva',
  })
  @Transform(trimString)
  @Length(2, 120, { message: ValidationMessage.LENGTH })
  @IsString({ message: ValidationMessage.STRING })
  customerName!: string;

  @ApiProperty({
    description: 'E-mail do cliente.',
    maxLength: 254,
    example: 'maria.silva@example.com',
  })
  @Transform(trimString)
  @MaxLength(254, { message: ValidationMessage.MAX_LENGTH })
  @IsEmail({}, { message: ValidationMessage.EMAIL })
  customerEmail!: string;

  @ApiProperty({
    description:
      'Itens do pedido. Cada produto aparece uma única vez; o preço vem do catálogo, nunca do cliente.',
    type: [CreateOrderItemDto],
    minItems: 1,
    maxItems: MAX_ORDER_ITEMS,
  })
  @ValidateNested({ each: true, message: ValidationMessage.OBJECT })
  @Type(() => CreateOrderItemDto)
  @ArrayUnique((item: CreateOrderItemDto | null) => item?.productId, {
    message: ValidationMessage.ARRAY_UNIQUE_PRODUCT,
  })
  @ArrayMinSize(1, { message: ValidationMessage.ARRAY_MIN_SIZE })
  @ArrayMaxSize(MAX_ORDER_ITEMS, { message: ValidationMessage.ARRAY_MAX_SIZE })
  @IsArray({ message: ValidationMessage.ARRAY })
  items!: CreateOrderItemDto[];
}
