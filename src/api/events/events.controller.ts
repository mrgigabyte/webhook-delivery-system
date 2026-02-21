import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { IsString, IsObject, IsOptional } from 'class-validator';
import { EventsService } from './events.service';
import { EventEnvelope } from '../../common/types';
import { v4 as uuidv4 } from 'uuid';

class PublishEventDto {
  @IsString()
  type: string; 

  @IsString()
  tenantId: string;

  @IsOptional()
  @IsString()
  version?: string;

  @IsObject()
  data: Record<string, any>;
}

@ApiTags('events')
@Controller('api/events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post('publish')
  @HttpCode(HttpStatus.ACCEPTED)
  async publish(@Body() dto: PublishEventDto) {
    const envelope: EventEnvelope = {
      id: uuidv4(),
      type: dto.type,
      tenantId: dto.tenantId,
      version: dto.version || '1.0',
      createdAt: new Date().toISOString(),
      data: dto.data,
    };

    const result = await this.eventsService.dispatch(envelope);
    return {
      eventId: envelope.id,
      ...result,
    };
  }
}
