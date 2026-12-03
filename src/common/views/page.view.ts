import { Type } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationQueryDto } from '../dtos/pagination-query.dto';

export class PageMetaView {
  @ApiProperty({ description: 'Página atual.', example: 1 })
  page!: number;

  @ApiProperty({ description: 'Itens por página.', example: 20 })
  limit!: number;

  @ApiProperty({ description: 'Total de itens encontrados.', example: 42 })
  total!: number;

  @ApiProperty({ description: 'Total de páginas.', example: 3 })
  totalPages!: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMetaView;
}

export function PageViewOf<T>(itemView: Type<T>): Type<Page<T>> {
  class PageView implements Page<T> {
    @ApiProperty({
      description: 'Itens da página atual.',
      type: itemView,
      isArray: true,
    })
    data!: T[];

    @ApiProperty({ description: 'Dados da paginação.', type: PageMetaView })
    meta!: PageMetaView;
  }
  return PageView;
}

export function toPage<T>(
  data: T[],
  total: number,
  pagination: PaginationQueryDto,
): Page<T> {
  return {
    data,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}
