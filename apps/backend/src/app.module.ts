import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { env } from './config/env.js';
import { PrismaModule } from './prisma/prisma.service.js';
import { AuditModule } from './common/audit.service.js';
import { JwtAuthGuard, RolesGuard } from './common/guards.js';
import { MailModule } from './mail/mail.service.js';
import { SmsModule } from './sms/sms.service.js';
import { AiModule } from './scans/ai/ai.service.js';
import { StorageModule } from './storage/storage.service.js';
import { NotificationsModule } from './notifications/notifications.service.js';
import { AuthModule } from './auth/auth.controller.js';
import { UsersModule } from './users/users.controller.js';
import { LanguagesModule } from './languages/languages.controller.js';
import { TranslationsModule } from './translations/translations.controller.js';
import { ContentModule } from './content/content.controller.js';
import { FactsModule } from './facts/facts.module.js';
import { ClinicalModule } from './clinical/clinical.module.js';
import { QuizModule } from './quiz/quiz.controller.js';
import { FoodsModule } from './foods/foods.controller.js';
import { IngredientsModule } from './ingredients/ingredients.controller.js';
import { ScansModule } from './scans/scans.controller.js';
import { AlertsModule } from './alerts/alerts.controller.js';
import { AdminModule } from './admin/admin.controller.js';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: env.JWT_ACCESS_SECRET,
      signOptions: { expiresIn: env.JWT_ACCESS_TTL as unknown as number },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuditModule,
    MailModule,
    SmsModule,
    AiModule,
    StorageModule,
    NotificationsModule,
    TranslationsModule,
    AuthModule,
    UsersModule,
    LanguagesModule,
    ContentModule,
    FactsModule,
    ClinicalModule,
    QuizModule,
    FoodsModule,
    IngredientsModule,
    ScansModule,
    AlertsModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
