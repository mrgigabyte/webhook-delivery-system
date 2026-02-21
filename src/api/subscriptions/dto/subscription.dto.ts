import {
  IsUrl,
  IsArray,
  IsString,
  IsOptional,
  ArrayNotEmpty,
  IsEnum,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EventType } from '../../../common/enums';

export class CreateSubscriptionDto {
  @ApiProperty({ example: 'https://myapp.example.com/webhooks' })
  @IsUrl({ require_tld: false }) 
  endpointUrl: string;

  @ApiProperty({
    description: 'Plain-text secret for signing. Will be stored encrypted.',
    example: 'my-super-secret-key',
    minLength: 16,
  })
  @IsString()
  @MinLength(16)
  secret: string;

  @ApiProperty({
    type: [String],
    enum: EventType,
    example: ['contact.created', 'deal.won'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(EventType, { each: true })
  events: string[];

  @ApiPropertyOptional({ example: 'some integration' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class SubscriptionResponseDto {
  id: string;
  tenantId: string;
  endpointUrl: string;
  events: string[];
  description: string;
  isActive: boolean;
  failureCount: number;
  createdAt: Date;
}
