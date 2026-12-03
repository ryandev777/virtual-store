import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../../config/environment';
import { JuntosSeFazPaymentGateway } from './juntos-se-faz-payment.gateway';
import { PAYMENT_GATEWAY } from './payment-gateway.interface';

@Module({
  imports: [
    HttpModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        baseURL: config.get('GATEWAY_BASE_URL', { infer: true }),
        timeout: config.get('GATEWAY_TIMEOUT_MS', { infer: true }),
        headers: {
          Authorization: `Bearer ${config.get('GATEWAY_TOKEN', { infer: true })}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      }),
    }),
  ],
  providers: [
    { provide: PAYMENT_GATEWAY, useClass: JuntosSeFazPaymentGateway },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentGatewayModule {}
