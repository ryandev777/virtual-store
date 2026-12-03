import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  FindOperator,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { ListPaymentsQueryDto } from '../dtos/list-payments-query.dto';
import { InvalidDateRangeException } from '../exceptions/invalid-date-range.exception';
import { PaymentNotFoundException } from '../exceptions/payment-not-found.exception';
import { Payment } from '../models/payment.entity';

@Injectable()
export class PaymentQueryService {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
  ) {}

  findAll(query: ListPaymentsQueryDto): Promise<[Payment[], number]> {
    return this.payments.findAndCount({
      where: {
        status: query.status,
        method: query.method,
        orderId: query.orderId,
        createdAt: this.createdAtFilter(query.createdFrom, query.createdTo),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: query.skip,
      take: query.limit,
    });
  }

  async findById(id: string): Promise<Payment> {
    const payment = await this.payments.findOne({
      where: { id },
      relations: { events: true },
      order: { events: { createdAt: 'ASC' } },
    });
    if (!payment) {
      throw new PaymentNotFoundException(id);
    }
    return payment;
  }

  private createdAtFilter(
    createdFrom?: string,
    createdTo?: string,
  ): FindOperator<Date> | undefined {
    const from = createdFrom ? new Date(createdFrom) : undefined;
    const to = createdTo ? new Date(createdTo) : undefined;

    if (from && to) {
      if (from > to) {
        throw new InvalidDateRangeException();
      }
      return Between(from, to);
    }
    if (from) {
      return MoreThanOrEqual(from);
    }
    if (to) {
      return LessThanOrEqual(to);
    }
    return undefined;
  }
}
