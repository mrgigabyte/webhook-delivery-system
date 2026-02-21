import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookDelivery } from '../../core/database/entities';

@Injectable()
export class DeliveriesService {
  constructor(
    @InjectRepository(WebhookDelivery)
    private deliveryRepo: Repository<WebhookDelivery>,
  ) {}

  async findBySubscription(
    tenantId: string,
    subscriptionId: string,
    limit = 50,
  ): Promise<WebhookDelivery[]> {
    return this.deliveryRepo.find({
      where: { subscriptionId, tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async findByDeliveryId(
    tenantId: string,
    deliveryId: string,
  ): Promise<WebhookDelivery[]> {
    const deliveries = await this.deliveryRepo.find({
      where: { deliveryId, tenantId },
      order: { attempt: 'ASC' },
    });
    if (!deliveries.length) throw new NotFoundException('Delivery not found');
    return deliveries;
  }

  async getStats(tenantId: string) {
    const raw = await this.deliveryRepo
      .createQueryBuilder('d')
      .select('d.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('d.tenant_id = :tenantId', { tenantId })
      .andWhere("d.created_at > NOW() - INTERVAL '24 hours'")
      .groupBy('d.status')
      .getRawMany();

    return raw.reduce((acc, row) => {
      acc[row.status] = parseInt(row.count);
      return acc;
    }, {} as Record<string, number>);
  }
}
