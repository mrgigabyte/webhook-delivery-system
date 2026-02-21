import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { QueueModule } from '../../shared/queue/queue.module';

@Module({
  imports: [SubscriptionsModule, QueueModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
