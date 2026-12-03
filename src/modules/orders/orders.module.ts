import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductsModule } from '../products/products.module';
import { OrdersController } from './controllers/orders.controller';
import { Order } from './models/order.entity';
import { OrderPaymentSyncService } from './services/order-payment-sync.service';
import { OrdersService } from './services/orders.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order]), ProductsModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderPaymentSyncService],
  exports: [OrderPaymentSyncService],
})
export class OrdersModule {}
