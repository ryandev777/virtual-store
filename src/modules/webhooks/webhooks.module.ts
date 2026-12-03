import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { WebhooksController } from './controllers/webhooks.controller';
import { WebhookSignatureGuard } from './guards/webhook-signature.guard';
import { WebhooksService } from './services/webhooks.service';

@Module({
  imports: [PaymentsModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookSignatureGuard],
})
export class WebhooksModule {}
