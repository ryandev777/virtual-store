import { OrderItem } from '../modules/orders/models/order-item.entity';
import { Order } from '../modules/orders/models/order.entity';
import { PaymentEvent } from '../modules/payments/models/payment-event.entity';
import { Payment } from '../modules/payments/models/payment.entity';
import { Product } from '../modules/products/models/product.entity';
import { WebhookEvent } from '../modules/webhooks/models/webhook-event.entity';

export const entities = [
  Product,
  Order,
  OrderItem,
  Payment,
  PaymentEvent,
  WebhookEvent,
];
