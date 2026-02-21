import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DlqController } from './dlq.controller';
import { DlqService } from './dlq.service';
import { WebhookDlqEntry, WebhookSubscription } from '../../core/database/entities';
import { QueueModule } from '../../shared/queue/queue.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WebhookDlqEntry, WebhookSubscription]),
    QueueModule,
  ],
  controllers: [DlqController],
  providers: [DlqService],
})
export class DlqModule {}
