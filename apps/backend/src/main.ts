import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.useBodyParser('json', { limit: '2mb' });
  app.set('trust proxy', 1);
  const origins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors({
    origin: origins.includes('*') ? true : origins,
    credentials: false,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-App-Language'],
  });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
  Logger.log(`NutriAlert API on http://localhost:${env.PORT}/api  (AI: ${env.AI_PROVIDER}, SMS: ${env.SMS_PROVIDER})`, 'Bootstrap');
}

void bootstrap();
