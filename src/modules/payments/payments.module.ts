import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentGatewayModule } from '../../integrations/payment-gateway/payment-gateway.module';
import { OrdersModule } from '../orders/orders.module';
import { OrderPaymentsController } from './controllers/order-payments.controller';
import { PaymentsController } from './controllers/payments.controller';
import { Payment } from './models/payment.entity';
import { PaymentQueryService } from './services/payment-query.service';
import { PaymentRegistrationService } from './services/payment-registration.service';
import { PaymentTransitionService } from './services/payment-transition.service';
import { PaymentsService } from './services/payments.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment]),
    OrdersModule,
    PaymentGatewayModule,
  ],
  controllers: [OrderPaymentsController, PaymentsController],
  providers: [
    PaymentsService,
    PaymentQueryService,
    PaymentRegistrationService,
    PaymentTransitionService,
  ],
  exports: [PaymentTransitionService],
})
export class PaymentsModule {}
