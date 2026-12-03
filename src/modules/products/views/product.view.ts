import { ApiProperty } from '@nestjs/swagger';
import { PageViewOf } from '../../../common/views/page.view';
import { Product } from '../models/product.entity';

export class ProductView {
  @ApiProperty({
    description: 'Identificador do produto.',
    format: 'uuid',
    example: '3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60',
  })
  id!: string;

  @ApiProperty({
    description: 'Nome do produto.',
    example: 'Camiseta Básica de Algodão',
  })
  name!: string;

  @ApiProperty({
    description: 'Descrição do produto.',
    example: 'Camiseta 100% algodão, disponível na cor preta.',
  })
  description!: string;

  @ApiProperty({ description: 'Preço em centavos.', example: 4990 })
  priceCents!: number;

  @ApiProperty({ description: 'Quantidade em estoque.', example: 50 })
  stock!: number;

  @ApiProperty({ description: 'Se está disponível para venda.', example: true })
  active!: boolean;

  @ApiProperty({
    description: 'Data de criação.',
    example: '2026-12-04T15:30:00.000Z',
  })
  createdAt!: Date;

  @ApiProperty({
    description: 'Data da última atualização.',
    example: '2026-12-04T15:30:00.000Z',
  })
  updatedAt!: Date;

  static fromEntity(product: Product): ProductView {
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      priceCents: product.priceCents,
      stock: product.stock,
      active: product.active,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }
}

export class ProductPageView extends PageViewOf(ProductView) {}
