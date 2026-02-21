import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './core/database/database.module';
import { SubscriptionsModule } from './api/subscriptions/subscriptions.module';
import { EventsModule } from './api/events/events.module';
import { DeliveriesModule } from './api/deliveries/deliveries.module';
import { DlqModule } from './api/dlq/dlq.module';
import { WorkersModule } from './workers.module';
import { QueueModule } from './shared/queue/queue.module';
import { SigningModule } from './shared/signing/signing.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    DatabaseModule,
    QueueModule,
    SigningModule,

    WorkersModule,

    SubscriptionsModule,
    EventsModule,
    DeliveriesModule,
    DlqModule,
  ],
})
export class AppModule {}
