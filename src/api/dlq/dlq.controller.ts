import {
  Controller,
  Get,
  Post,
  Param,
  Headers,
  Query,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiHeader } from '@nestjs/swagger';
import { DlqService } from './dlq.service';

@ApiTags('dlq')
@ApiHeader({ name: 'X-Tenant-ID', required: true })
@Controller('api/dlq')
export class DlqController {
  constructor(private readonly service: DlqService) {}

  @Get()
  @ApiOperation({ summary: 'List all DLQ entries for a tenant' })
  findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.service.findAll(tenantId, limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single DLQ entry' })
  findOne(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.service.findOne(tenantId, id);
  }

  @Post(':id/replay')
  @ApiOperation({ summary: 'Replay a single DLQ entry' })
  replay(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.service.replay(tenantId, id);
  }

  @Post('replay/all')
  @ApiOperation({ summary: 'Bulk replay all un-replayed DLQ entries for a tenant' })
  replayAll(@Headers('x-tenant-id') tenantId: string) {
    return this.service.replayAll(tenantId);
  }
}
