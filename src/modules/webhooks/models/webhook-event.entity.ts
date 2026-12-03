import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Payment } from '../../payments/models/payment.entity';
import { WebhookEventOutcome } from './webhook-event-outcome.enum';
import { WebhookEventType } from './webhook-event-type.enum';

export const WEBHOOK_EVENT_ID_CONSTRAINT = 'uq_webhook_events_event_id';

@Entity('webhook_events')
@Unique(WEBHOOK_EVENT_ID_CONSTRAINT, ['eventId'])
@Index(['paymentId'])
export class WebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  eventId!: string;

  @Column({
    type: 'enum',
    enum: WebhookEventType,
    enumName: 'webhook_event_type',
  })
  eventType!: WebhookEventType;

  @Column({ type: 'uuid' })
  paymentId!: string;

  @ManyToOne(() => Payment, { onDelete: 'RESTRICT' })
  @JoinColumn()
  payment!: Payment;

  @Column({
    type: 'enum',
    enum: WebhookEventOutcome,
    enumName: 'webhook_event_outcome',
  })
  outcome!: WebhookEventOutcome;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @CreateDateColumn({ type: 'timestamptz' })
  receivedAt!: Date;
}
