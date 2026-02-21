import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('webhook_dlq_entries')
@Index(['tenantId', 'createdAt'])
export class WebhookDlqEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'delivery_id' })
  @Index()
  deliveryId: string;

  @Column({ name: 'subscription_id' })
  subscriptionId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'event_id' })
  eventId: string;

  @Column({ name: 'event_type' })
  eventType: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ name: 'total_attempts', default: 7 })
  totalAttempts: number;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string;

  @Column({ name: 'last_status_code', nullable: true })
  lastStatusCode: number;

  @Column({ name: 'replayed_at', type: 'timestamptz', nullable: true })
  replayedAt: Date;

  @Column({ name: 'is_replayed', default: false })
  isReplayed: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
