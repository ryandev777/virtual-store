import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CreateProductDto } from '../dtos/create-product.dto';
import { ListProductsQueryDto } from '../dtos/list-products-query.dto';
import { ProductNotFoundException } from '../exceptions/product-not-found.exception';
import { Product } from '../models/product.entity';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly products: Repository<Product>,
  ) {}

  findAll(query: ListProductsQueryDto): Promise<[Product[], number]> {
    return this.products.findAndCount({
      where: { active: query.active },
      order: { name: 'ASC', id: 'ASC' },
      skip: query.skip,
      take: query.limit,
    });
  }

  async findById(id: string): Promise<Product> {
    const product = await this.products.findOneBy({ id });
    if (!product) {
      throw new ProductNotFoundException(id);
    }
    return product;
  }

  findByIds(ids: string[]): Promise<Product[]> {
    return this.products.findBy({ id: In(ids) });
  }

  create(dto: CreateProductDto): Promise<Product> {
    return this.products.save(this.products.create(dto));
  }
}
