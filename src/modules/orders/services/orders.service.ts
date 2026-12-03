import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsRelations, Repository } from 'typeorm';
import { ProductsService } from '../../products/services/products.service';
import { CreateOrderDto } from '../dtos/create-order.dto';
import { ListOrdersQueryDto } from '../dtos/list-orders-query.dto';
import { OrderNotFoundException } from '../exceptions/order-not-found.exception';
import { OrderTotalLimitExceededException } from '../exceptions/order-total-limit-exceeded.exception';
import { OrderStatus } from '../models/order-status.enum';
import { Order } from '../models/order.entity';
import { resolveAvailableItems } from './item-availability';
import {
  calculateOrderTotal,
  MAX_ORDER_TOTAL_CENTS,
} from './order-total.calculator';

const ORDER_RELATIONS: FindOptionsRelations<Order> = {
  items: { product: true },
  payments: true,
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orders: Repository<Order>,
    private readonly productsService: ProductsService,
  ) {}

  async create(dto: CreateOrderDto): Promise<Order> {
    const products = await this.productsService.findByIds(
      dto.items.map((item) => item.productId),
    );
    const items = resolveAvailableItems(dto.items, products).map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPriceCents: item.product.priceCents,
    }));

    const totalCents = calculateOrderTotal(items);
    if (totalCents > MAX_ORDER_TOTAL_CENTS) {
      throw new OrderTotalLimitExceededException(MAX_ORDER_TOTAL_CENTS);
    }

    const order = await this.orders.save(
      this.orders.create({
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        status: OrderStatus.PendingPayment,
        totalCents,
        items,
      }),
    );
    return this.findById(order.id);
  }

  findAll(query: ListOrdersQueryDto): Promise<[Order[], number]> {
    return this.orders.findAndCount({
      where: { status: query.status },
      relations: ORDER_RELATIONS,
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: query.skip,
      take: query.limit,
    });
  }

  async findById(id: string): Promise<Order> {
    const order = await this.orders.findOne({
      where: { id },
      relations: ORDER_RELATIONS,
    });
    if (!order) {
      throw new OrderNotFoundException(id);
    }
    return order;
  }
}
