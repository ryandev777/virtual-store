import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimString } from '../../../common/validation/transformers';
import { ValidationMessage } from '../../../common/validation/validation-messages';

export const MAX_PRICE_CENTS = 100_000_000;
export const MAX_STOCK = 1_000_000;

export class CreateProductDto {
  @ApiProperty({
    description: 'Nome do produto.',
    minLength: 2,
    maxLength: 120,
    example: 'Camiseta Básica de Algodão',
  })
  @Transform(trimString)
  @Length(2, 120, { message: ValidationMessage.LENGTH })
  @IsString({ message: ValidationMessage.STRING })
  name!: string;

  @ApiProperty({
    description: 'Descrição do produto.',
    maxLength: 1000,
    example: 'Camiseta 100% algodão, disponível na cor preta.',
  })
  @Transform(trimString)
  @MaxLength(1000, { message: ValidationMessage.MAX_LENGTH })
  @IsString({ message: ValidationMessage.STRING })
  description!: string;

  @ApiProperty({
    description: 'Preço em centavos (inteiro). Ex.: 4990 = R$ 49,90.',
    minimum: 1,
    maximum: MAX_PRICE_CENTS,
    example: 4990,
  })
  @Min(1, { message: ValidationMessage.MIN })
  @Max(MAX_PRICE_CENTS, { message: ValidationMessage.MAX })
  @IsInt({ message: ValidationMessage.INTEGER })
  priceCents!: number;

  @ApiProperty({
    description: 'Quantidade disponível em estoque.',
    minimum: 0,
    maximum: MAX_STOCK,
    example: 50,
  })
  @Min(0, { message: ValidationMessage.MIN })
  @Max(MAX_STOCK, { message: ValidationMessage.MAX })
  @IsInt({ message: ValidationMessage.INTEGER })
  stock!: number;

  @ApiPropertyOptional({
    description: 'Se o produto está disponível para venda.',
    default: true,
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: ValidationMessage.BOOLEAN })
  active?: boolean;
}
