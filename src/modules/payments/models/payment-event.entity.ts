import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PaymentEventSource } from './payment-event-source.enum';
import { PaymentStatus } from './payment-status.enum';
import { Payment } from './payment.entity';

@Entity('payment_events')
@Index(['paymentId', 'createdAt'])
export class PaymentEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  paymentId!: string;

  @ManyToOne(() => Payment, (payment) => payment.events, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn()
  payment!: Payment;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    enumName: 'payment_status',
    nullable: true,
  })
  fromStatus!: PaymentStatus | null;

  @Column({ type: 'enum', enum: PaymentStatus, enumName: 'payment_status' })
  toStatus!: PaymentStatus;

  @Column({
    type: 'enum',
    enum: PaymentEventSource,
    enumName: 'payment_event_source',
  })
  source!: PaymentEventSource;

  @Column({ type: 'jsonb', nullable: true })
  payload!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
