import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { WebhookSubscription } from '../../core/database/entities';
import { CreateSubscriptionDto } from './dto/subscription.dto';

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(WebhookSubscription)
    private subscriptionRepo: Repository<WebhookSubscription>,
  ) {}

  async create(tenantId: string, dto: CreateSubscriptionDto): Promise<WebhookSubscription> {
    const existing = await this.subscriptionRepo.findOneBy({
      tenantId,
      endpointUrl: dto.endpointUrl,
    });
    if (existing) {
      throw new ConflictException(
        'A subscription for this endpoint URL already exists for your tenant',
      );
    }

    const secretHash = crypto.createHash('sha256').update(dto.secret).digest('hex');

    const subscription = this.subscriptionRepo.create({
      tenantId,
      endpointUrl: dto.endpointUrl,
      secretHash,
      events: dto.events,
      description: dto.description,
    });

    return this.subscriptionRepo.save(subscription);
  }

  async findAll(tenantId: string): Promise<WebhookSubscription[]> {
    return this.subscriptionRepo.findBy({ tenantId });
  }

  async findOne(tenantId: string, id: string): Promise<WebhookSubscription> {
    const sub = await this.subscriptionRepo.findOneBy({ id, tenantId });
    if (!sub) throw new NotFoundException('Subscription not found');
    return sub;
  }

  async disable(tenantId: string, id: string): Promise<WebhookSubscription> {
    const sub = await this.findOne(tenantId, id);
    sub.isActive = false;
    sub.disabledAt = new Date();
    return this.subscriptionRepo.save(sub);
  }

  async enable(tenantId: string, id: string): Promise<WebhookSubscription> {
    const sub = await this.findOne(tenantId, id);
    sub.isActive = true;
    sub.disabledAt = null;
    sub.failureCount = 0;
    return this.subscriptionRepo.save(sub);
  }

  async delete(tenantId: string, id: string): Promise<void> {
    const sub = await this.findOne(tenantId, id);
    await this.subscriptionRepo.remove(sub);
  }


  async resolveSubscriptions(tenantId: string, eventType: string): Promise<WebhookSubscription[]> {
    return this.subscriptionRepo
      .createQueryBuilder('s')
      .where('s.tenant_id = :tenantId', { tenantId })
      .andWhere('s.is_active = true')
      .andWhere(':eventType = ANY(s.events)', { eventType })
      .getMany();
  }
}
