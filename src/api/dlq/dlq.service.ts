import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookDlqEntry, WebhookSubscription } from '../../core/database/entities';
import { QueueService } from '../../shared/queue/queue.service';

@Injectable()
export class DlqService {
  private readonly logger = new Logger(DlqService.name);

  constructor(
    @InjectRepository(WebhookDlqEntry)
    private dlqRepo: Repository<WebhookDlqEntry>,
    @InjectRepository(WebhookSubscription)
    private subscriptionRepo: Repository<WebhookSubscription>,
    private queueService: QueueService,
  ) {}

  async findAll(tenantId: string, limit = 50): Promise<WebhookDlqEntry[]> {
    return this.dlqRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async findOne(tenantId: string, id: string): Promise<WebhookDlqEntry> {
    const entry = await this.dlqRepo.findOneBy({ id, tenantId });
    if (!entry) throw new NotFoundException('DLQ entry not found');
    return entry;
  }

  /**
   * Replay a single DLQ entry — re-enqueues it with attempt reset to 1.
   */
  async replay(tenantId: string, id: string): Promise<{ message: string }> {
    const entry = await this.findOne(tenantId, id);

    // Re-enable the subscription if it was disabled
    const sub = await this.subscriptionRepo.findOneBy({ id: entry.subscriptionId });
    if (!sub) throw new NotFoundException('Subscription no longer exists');

    await this.queueService.enqueueDelivery({
      deliveryId: entry.deliveryId,
      subscriptionId: entry.subscriptionId,
      tenantId: entry.tenantId,
      eventId: entry.eventId,
      eventType: entry.eventType,
      payload: entry.payload as any,
      attempt: 1,
    });

    await this.dlqRepo.update(id, {
      isReplayed: true,
      replayedAt: new Date(),
    });

    this.logger.log(`Replayed DLQ entry ${id} (delivery ${entry.deliveryId})`);
    return { message: 'Delivery re-enqueued for replay' };
  }

  /**
   * Bulk replay all un-replayed DLQ entries for a tenant.
   */
  async replayAll(tenantId: string): Promise<{ replayed: number }> {
    const entries = await this.dlqRepo.find({
      where: { tenantId, isReplayed: false },
      take: 100,
    });

    let replayed = 0;
    for (const entry of entries) {
      try {
        await this.replay(tenantId, entry.id);
        replayed++;
      } catch (err) {
        this.logger.warn(`Failed to replay DLQ entry ${entry.id}: ${err.message}`);
      }
    }

    return { replayed };
  }
}
