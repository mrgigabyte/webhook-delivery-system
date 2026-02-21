import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { QUEUE_NAMES, DeliveryStatus } from '../../../common/enums';
import { DeliveryJobData, DeliveryResult } from '../../../common/types';
import { QueueService } from '../queue.service';
import { SigningService } from '../../signing/signing.service';
import { backoffDelayMs } from '../backoff.util';
import { WebhookDelivery } from '../../../core/database/entities/webhook-delivery.entity';
import { WebhookSubscription } from '../../../core/database/entities/webhook-subscription.entity';
import { WebhookDlqEntry } from '../../../core/database/entities/webhook-dlq-entry.entity';

const MAX_ATTEMPTS = 7;
const ENDPOINT_DISABLE_THRESHOLD = 10;

@Processor(QUEUE_NAMES.DELIVERY)
export class DeliveryProcessor extends WorkerHost {
  private readonly logger = new Logger(DeliveryProcessor.name);

  constructor(
    @InjectRepository(WebhookDelivery)
    private deliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(WebhookSubscription)
    private subscriptionRepo: Repository<WebhookSubscription>,
    @InjectRepository(WebhookDlqEntry)
    private dlqRepo: Repository<WebhookDlqEntry>,
    private queueService: QueueService,
    private signingService: SigningService,
    private config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<DeliveryJobData>): Promise<void> {
    const data = job.data;
    this.logger.log(`Processing delivery ${data.deliveryId} (attempt ${data.attempt})`);

    const subscription = await this.subscriptionRepo.findOneBy({ id: data.subscriptionId });
    if (!subscription || !subscription.isActive) {
      this.logger.warn(`Subscription ${data.subscriptionId} not found or disabled. Skipping.`);
      return;
    }

    const result = await this.deliverPayload(data, subscription);

    await this.persistDeliveryLog(data, result);

    if (result.success) {
      this.logger.log(`Delivery ${data.deliveryId} succeeded on attempt ${data.attempt}`);
      await this.subscriptionRepo.update(subscription.id, { failureCount: 0 });
    } else {
      await this.handleFailure(data, subscription, result);
    }
  }

  private async deliverPayload(
    data: DeliveryJobData,
    subscription: WebhookSubscription,
  ): Promise<DeliveryResult> {
    const body = JSON.stringify(data.payload);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signingService.signPayload(subscription.secretHash, body, timestamp);
    const headers = this.signingService.buildHeaders({
      deliveryId: data.deliveryId,
      timestamp,
      signature,
      eventType: data.eventType,
      attempt: data.attempt,
    });

    const timeoutMs = this.config.get<number>('WEBHOOK_TIMEOUT_MS', 5000);
    const start = Date.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(subscription.endpointUrl, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const durationMs = Date.now() - start;
      const success = response.status >= 200 && response.status < 300;

      return {
        success,
        statusCode: response.status,
        durationMs,
        error: success ? undefined : `Non-2xx response: ${response.status}`,
      };
    } catch (err) {
      return {
        success: false,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }

  private async persistDeliveryLog(
    data: DeliveryJobData,
    result: DeliveryResult,
  ): Promise<void> {
    const delivery = await this.deliveryRepo.findOneBy({ deliveryId: data.deliveryId, attempt: data.attempt })
      ?? this.deliveryRepo.create({
          deliveryId: data.deliveryId,
          subscriptionId: data.subscriptionId,
          tenantId: data.tenantId,
          eventId: data.eventId,
          eventType: data.eventType,
          payload: data.payload,
          attempt: data.attempt,
        });

    delivery.statusCode = result.statusCode;
    delivery.durationMs = result.durationMs;
    delivery.errorMessage = result.error;
    delivery.status = result.success
      ? DeliveryStatus.SUCCESS
      : data.attempt >= MAX_ATTEMPTS
      ? DeliveryStatus.DEAD
      : DeliveryStatus.RETRYING;

    if (result.success) {
      delivery.deliveredAt = new Date();
    }

    await this.deliveryRepo.save(delivery);
  }

  private async handleFailure(
    data: DeliveryJobData,
    subscription: WebhookSubscription,
    result: DeliveryResult,
  ): Promise<void> {
    const nextAttempt = data.attempt + 1;

    if (data.attempt >= MAX_ATTEMPTS) {
      // Move to DLQ
      await this.dlqRepo.save(
        this.dlqRepo.create({
          deliveryId: data.deliveryId,
          subscriptionId: data.subscriptionId,
          tenantId: data.tenantId,
          eventId: data.eventId,
          eventType: data.eventType,
          payload: data.payload,
          totalAttempts: data.attempt,
          lastError: result.error,
          lastStatusCode: result.statusCode,
        }),
      );

      const newFailureCount = subscription.failureCount + 1;
      const disableThreshold = this.config.get<number>('ENDPOINT_DISABLE_FAILURE_THRESHOLD', ENDPOINT_DISABLE_THRESHOLD);

      if (newFailureCount >= disableThreshold) {
        await this.subscriptionRepo.update(subscription.id, {
          failureCount: newFailureCount,
          isActive: false,
          disabledAt: new Date(),
        });
        this.logger.warn(
          `Auto-disabled endpoint ${subscription.endpointUrl} for tenant ${subscription.tenantId} after ${newFailureCount} failures`,
        );
      } else {
        await this.subscriptionRepo.update(subscription.id, {
          failureCount: newFailureCount,
        });
      }
      return;
    }

    const delayMs = backoffDelayMs(nextAttempt);
    await this.queueService.enqueueRetry(
      { ...data, attempt: nextAttempt },
      delayMs,
    );

    this.logger.log(
      `Scheduled retry ${nextAttempt}/${MAX_ATTEMPTS} for ${data.deliveryId} in ${Math.round(delayMs / 1000)}s`,
    );
  }
}
