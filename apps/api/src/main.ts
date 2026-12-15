import * as dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { PrismaService } from './common/prisma.service';
import { DistributedRateLimiter, PrismaRateLimiterStore } from './common/rate-limiter';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import {
  setupSwagger,
  SWAGGER_DOCS_PATH,
  SWAGGER_JSON_PATH,
  SWAGGER_YAML_PATH,
} from './swagger.config';

async function bootstrap() {
  const logger = new Logger('MintBridgeAPI');
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Configure durable rate-limit store (Redis when REDIS_URL is provisioned; Postgres otherwise)
  if (!process.env.REDIS_URL) {
    const prisma = app.get(PrismaService);
    DistributedRateLimiter.setStore(new PrismaRateLimiterStore(prisma));
    logger.log('🔐 DistributedRateLimiter using durable PostgreSQL store (set REDIS_URL to switch to Redis).');
  } else {
    logger.log('🔐 REDIS_URL detected; configure RedisRateLimiterStore client for multi-replica Redis rate limiting.');
  }

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  // Swagger OpenAPI Documentation
  setupSwagger(app);

  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST;
  await (host ? app.listen(port, host) : app.listen(port));
  logger.log(`🚀 MINTBRIDGE Backend running at http://localhost:${port}`);
  logger.log(`📖 Swagger UI available at http://localhost:${port}/${SWAGGER_DOCS_PATH}`);
  logger.log(`📄 OpenAPI JSON: http://localhost:${port}/${SWAGGER_JSON_PATH} | YAML: /${SWAGGER_YAML_PATH}`);
}

bootstrap();
