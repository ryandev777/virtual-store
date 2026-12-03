import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Order } from '../../orders/models/order.entity';
import { PaymentEvent } from './payment-event.entity';
import { PaymentMethod } from './payment-method.enum';
import { PaymentStatus } from './payment-status.enum';

export const ACTIVE_PAYMENT_STATUSES = [
  PaymentStatus.Pending,
  PaymentStatus.Approved,
] as const;

export const ONE_ACTIVE_PAYMENT_PER_ORDER_INDEX = 'uq_payments_order_id_active';
export const IDEMPOTENCY_KEY_CONSTRAINT = 'uq_payments_idempotency_key';

@Entity('payments')
@Index(['orderId'])
@Index(['status'])
@Index(['createdAt'])
@Index(ONE_ACTIVE_PAYMENT_PER_ORDER_INDEX, ['orderId'], {
  unique: true,
  where: `"status" IN ('pending', 'approved')`,
})
@Unique(IDEMPOTENCY_KEY_CONSTRAINT, ['idempotencyKey'])
@Check('chk_payments_amount_cents_positive', '"amount_cents" > 0')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @ManyToOne(() => Order, (order) => order.payments, { onDelete: 'RESTRICT' })
  @JoinColumn()
  order!: Order;

  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  externalId!: string | null;

  @Column({ type: 'integer' })
  amountCents!: number;

  @Column({ type: 'char', length: 3, default: 'BRL' })
  currency!: string;

  @Column({ type: 'enum', enum: PaymentMethod, enumName: 'payment_method' })
  method!: PaymentMethod;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    enumName: 'payment_status',
    default: PaymentStatus.Pending,
  })
  status!: PaymentStatus;

  @Column({ type: 'text', nullable: true })
  pixCode!: string | null;

  @Column({ type: 'varchar', length: 255 })
  idempotencyKey!: string;

  @Column({ type: 'char', length: 64 })
  requestHash!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  failureReason!: string | null;

  @OneToMany(() => PaymentEvent, (event) => event.payment)
  events!: PaymentEvent[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
