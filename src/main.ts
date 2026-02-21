import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Global validation pipe — whitelist strips unknown props
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Global exception handler
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Uniform response envelope
  app.useGlobalInterceptors(new TransformResponseInterceptor());

  // Swagger / OpenAPI
  const config = new DocumentBuilder()
    .setTitle('Webhook Delivery System')
    .setDescription(
      'Enterprise-grade webhook delivery, retry, DLQ, and replay API. ' +
        'Supports HMAC-SHA256 signed payloads, exponential backoff, multi-tenant isolation.',
    )
    .setVersion('1.0.0')
    .addTag('subscriptions', 'Manage webhook endpoint subscriptions')
    .addTag('events', 'Publish domain events (internal)')
    .addTag('deliveries', 'View delivery logs and attempt history')
    .addTag('dlq', 'Dead Letter Queue management and replay')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`Application running on http://localhost:${port}`);
  logger.log(`Swagger docs at http://localhost:${port}/api/docs`);
}

bootstrap();
