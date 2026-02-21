import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QueueModule } from '@shared/queue/queue.module';
import { SigningModule } from '@shared/signing/signing.module';
import { QueueService } from '@shared/queue/queue.service';
import { DeliveryProcessor } from '@shared/queue/processors/delivery.processor';
import { RetryProcessor } from '@shared/queue/processors/retry.processor';
import {
  WebhookDelivery,
  WebhookSubscription,
  WebhookDlqEntry,
} from '@core/database/entities';

@Module({
  imports: [
    QueueModule,
    SigningModule,
    TypeOrmModule.forFeature([WebhookDelivery, WebhookSubscription, WebhookDlqEntry]),
  ],
  providers: [QueueService, DeliveryProcessor, RetryProcessor],
})
export class WorkersModule {}
