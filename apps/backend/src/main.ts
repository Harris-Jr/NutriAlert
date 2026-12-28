import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.useBodyParser('json', { limit: '2mb' });
  // NUL characters are never valid input here; refuse them before they reach the database.
  app.use((req: { originalUrl: string }, res: { status: (n: number) => { json: (b: unknown) => void } }, next: () => void) => {
    if (/%00/i.test(req.originalUrl)) return res.status(400).json({ statusCode: 400, message: 'Invalid characters in request' });
    next();
  });
  // Only trust X-Forwarded-For from the configured number of proxies (see TRUST_PROXY).
  app.set('trust proxy', env.TRUST_PROXY === 0 ? false : env.TRUST_PROXY);
  const origins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors({
    origin: origins.includes('*') ? true : origins,
    credentials: false,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-App-Language'],
  });
  app.useGlobalFilters(new PrismaExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
  Logger.log(`NutriAlert API on http://localhost:${env.PORT}/api  (AI: ${env.AI_PROVIDER}, SMS: ${env.SMS_PROVIDER})`, 'Bootstrap');
}

void bootstrap();
