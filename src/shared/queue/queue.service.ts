import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '../../common/enums';
import { DeliveryJobData } from '../../common/types';

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.DELIVERY) private deliveryQueue: Queue,
    @InjectQueue(QUEUE_NAMES.RETRY) private retryQueue: Queue,
    @InjectQueue(QUEUE_NAMES.DLQ) private dlqQueue: Queue,
  ) {}

  async enqueueDelivery(job: DeliveryJobData): Promise<void> {
    await this.deliveryQueue.add('deliver', job, {
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: false,
    });
    this.logger.log(`Enqueued delivery ${job.deliveryId} (attempt ${job.attempt})`);
  }

  async enqueueRetry(job: DeliveryJobData, delayMs: number): Promise<void> {
    await this.retryQueue.add('retry', job, {
      delay: delayMs,
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: false,
    });
    this.logger.log(
      `Enqueued retry for delivery ${job.deliveryId} (attempt ${job.attempt}) with ${delayMs}ms delay`,
    );
  }

  async enqueueDLQ(job: DeliveryJobData, lastError?: string): Promise<void> {
    await this.dlqQueue.add('dlq', { ...job, lastError }, {
      removeOnComplete: false,
      removeOnFail: false,
    });
    this.logger.warn(
      `Sent delivery ${job.deliveryId} to DLQ after ${job.attempt - 1} attempts`,
    );
  }
}
