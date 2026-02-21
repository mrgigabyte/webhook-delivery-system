import { Controller, Get, Param, Query, Headers, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiHeader, ApiQuery } from '@nestjs/swagger';
import { DeliveriesService } from './deliveries.service';

@ApiTags('deliveries')
@ApiHeader({ name: 'X-Tenant-ID', required: true })
@Controller('api/deliveries')
export class DeliveriesController {
  constructor(private readonly service: DeliveriesService) {}

  @Get('subscription/:subscriptionId')
  @ApiOperation({ summary: 'List delivery attempts for a subscription' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findBySubscription(
    @Headers('x-tenant-id') tenantId: string,
    @Param('subscriptionId') subscriptionId: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.service.findBySubscription(tenantId, subscriptionId, limit);
  }

  @Get(':deliveryId/attempts')
  @ApiOperation({ summary: 'Get all retry attempts for a delivery ID' })
  findAttempts(
    @Headers('x-tenant-id') tenantId: string,
    @Param('deliveryId') deliveryId: string,
  ) {
    return this.service.findByDeliveryId(tenantId, deliveryId);
  }

  @Get('stats/summary')
  @ApiOperation({ summary: 'Delivery success/failure stats for last 24 hours' })
  getStats(@Headers('x-tenant-id') tenantId: string) {
    return this.service.getStats(tenantId);
  }
}
