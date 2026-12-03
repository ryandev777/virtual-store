import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { ValidationMessage } from '../validation/validation-messages';

export const MAX_PAGE_SIZE = 100;

export class PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Número da página, começando em 1.',
    minimum: 1,
    default: 1,
    example: 1,
  })
  @Type(() => Number)
  @Min(1, { message: ValidationMessage.MIN })
  @IsInt({ message: ValidationMessage.INTEGER })
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Quantidade de itens por página.',
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: 20,
    example: 20,
  })
  @Type(() => Number)
  @Min(1, { message: ValidationMessage.MIN })
  @Max(MAX_PAGE_SIZE, { message: ValidationMessage.MAX })
  @IsInt({ message: ValidationMessage.INTEGER })
  limit: number = 20;

  get skip(): number {
    return (this.page - 1) * this.limit;
  }
}
