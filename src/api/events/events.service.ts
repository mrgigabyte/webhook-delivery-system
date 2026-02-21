import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { EventEnvelope } from '../../common/types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { QueueService } from '../../shared/queue/queue.service';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private subscriptionsService: SubscriptionsService,
    private queueService: QueueService,
  ) {}


  // this will dispatch an event to all the matching subscribers
  async dispatch(event: EventEnvelope): Promise<{ dispatched: number }> {
    const subscriptions = await this.subscriptionsService.resolveSubscriptions(
      event.tenantId,
      event.type,
    );

    this.logger.log(
      `Dispatching event ${event.id} (${event.type}) to ${subscriptions.length} subscriber(s) for tenant ${event.tenantId}`,
    );

    const dispatchPromises = subscriptions.map((sub) => {
      const deliveryId = uuidv4(); 
      return this.queueService.enqueueDelivery({
        deliveryId,
        subscriptionId: sub.id,
        tenantId: event.tenantId,
        eventId: event.id,
        eventType: event.type,
        payload: event,
        attempt: 1,
      });
    });

    await Promise.all(dispatchPromises);

    return { dispatched: subscriptions.length };
  }
}
