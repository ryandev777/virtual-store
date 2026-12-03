import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto';
import { toBoolean } from '../../../common/validation/transformers';
import { ValidationMessage } from '../../../common/validation/validation-messages';

export class ListProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Filtra por produtos ativos (true) ou inativos (false). Sem o filtro, lista todos.',
    example: true,
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: ValidationMessage.BOOLEAN })
  active?: boolean;
}
