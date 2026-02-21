import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/enums';
import { DeliveryJobData } from '../../../common/types';
import { QueueService } from '../queue.service';

// this processor just re-enqueues the job to the delivery queue
@Processor(QUEUE_NAMES.RETRY)
export class RetryProcessor extends WorkerHost {
  private readonly logger = new Logger(RetryProcessor.name);

  constructor(private queueService: QueueService) {
    super();
  }

  async process(job: Job<DeliveryJobData>): Promise<void> {
    this.logger.log(
      `Re-enqueuing delivery ${job.data.deliveryId} (attempt ${job.data.attempt}) from retry queue`,
    );
    await this.queueService.enqueueDelivery(job.data);
  }
}
