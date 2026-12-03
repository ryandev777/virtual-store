import { ApiProperty } from '@nestjs/swagger';
import { PageViewOf } from '../../../common/views/page.view';
import { OrderItem } from '../models/order-item.entity';
import { OrderStatus } from '../models/order-status.enum';
import { Order } from '../models/order.entity';

export class OrderItemView {
  @ApiProperty({
    description: 'Identificador do item.',
    format: 'uuid',
    example: '7a1d9c3e-2b4f-4e6a-9c8d-0e1f2a3b4c5d',
  })
  id!: string;

  @ApiProperty({
    description: 'Identificador do produto.',
    format: 'uuid',
    example: '3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60',
  })
  productId!: string;

  @ApiProperty({
    description: 'Nome do produto.',
    example: 'Camiseta Básica de Algodão',
  })
  productName!: string;

  @ApiProperty({ description: 'Quantidade comprada.', example: 2 })
  quantity!: number;

  @ApiProperty({
    description: 'Preço unitário em centavos, congelado no momento da compra.',
    example: 4990,
  })
  unitPriceCents!: number;

  @ApiProperty({
    description: 'Subtotal do item em centavos (quantidade × preço unitário).',
    example: 9980,
  })
  subtotalCents!: number;

  static fromEntity(item: OrderItem): OrderItemView {
    return {
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      subtotalCents: item.unitPriceCents * item.quantity,
    };
  }
}

export class OrderView {
  @ApiProperty({
    description: 'Identificador do pedido.',
    format: 'uuid',
    example: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e',
  })
  id!: string;

  @ApiProperty({ description: 'Nome do cliente.', example: 'Maria Silva' })
  customerName!: string;

  @ApiProperty({
    description: 'E-mail do cliente.',
    example: 'maria.silva@example.com',
  })
  customerEmail!: string;

  @ApiProperty({
    description: 'Status do pedido. Acompanha o status do pagamento.',
    enum: OrderStatus,
    enumName: 'OrderStatus',
    example: OrderStatus.PendingPayment,
  })
  status!: OrderStatus;

  @ApiProperty({
    description: 'Total do pedido em centavos, calculado pelo servidor.',
    example: 17970,
  })
  totalCents!: number;

  @ApiProperty({ description: 'Itens do pedido.', type: [OrderItemView] })
  items!: OrderItemView[];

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

  static fromEntity(order: Order): OrderView {
    return {
      id: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      status: order.status,
      totalCents: order.totalCents,
      items: order.items.map((item) => OrderItemView.fromEntity(item)),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
}

export class OrderPageView extends PageViewOf(OrderView) {}
