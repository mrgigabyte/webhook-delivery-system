import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Headers,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiHeader } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionDto } from './dto/subscription.dto';

// here X-Tenant-ID is just an identifier for a user, we can use JWT auth here also. For demo purpose I've assumed this
@ApiTags('subscriptions')
@ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
@Controller('api/subscriptions')
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}

  @Post()
  @ApiOperation({ summary: 'Register a new webhook subscription' })
  create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.service.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all subscriptions for a tenant' })
  findAll(@Headers('x-tenant-id') tenantId: string) {
    return this.service.findAll(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single subscription' })
  findOne(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenantId, id);
  }

  @Patch(':id/disable')
  @ApiOperation({ summary: 'Disable a subscription endpoint' })
  disable(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.disable(tenantId, id);
  }

  @Patch(':id/enable')
  @ApiOperation({ summary: 'Re-enable a disabled subscription endpoint' })
  enable(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.enable(tenantId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a subscription' })
  delete(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.delete(tenantId, id);
  }
}
