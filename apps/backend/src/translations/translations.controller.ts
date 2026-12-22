import { Body, Controller, Get, Module, Param, Post, Put } from '@nestjs/common';
import { reviewDecisionSchema, STAFF_ROLES, translationUpsertSchema } from '@nutrialert/shared';
import { CurrentUser, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { TranslationsService } from './translations.service.js';

@Controller('admin/translations')
@Roles(...STAFF_ROLES)
export class TranslationsController {
  constructor(private readonly svc: TranslationsService) {}

  @Get('queue')
  queue() {
    return this.svc.reviewQueue();
  }

  @Get(':entity/:id')
  list(@Param('entity') entity: string, @Param('id') id: string) {
    return this.svc.list(entity, id);
  }

  @Put(':entity/:id/:lang')
  upsert(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Param('lang') lang: string,
    @Body(zod(translationUpsertSchema)) body: { fields: Record<string, unknown> },
    @CurrentUser() user: RequestUser,
  ) {
    return this.svc.upsert(entity, id, lang, body.fields, user);
  }

  @Post(':entity/:id/:lang/submit')
  submit(@Param('entity') e: string, @Param('id') id: string, @Param('lang') l: string, @CurrentUser() u: RequestUser) {
    return this.svc.submit(e, id, l, u);
  }

  @Post(':entity/:id/:lang/verify')
  verify(
    @Param('entity') e: string,
    @Param('id') id: string,
    @Param('lang') l: string,
    @Body(zod(reviewDecisionSchema)) b: { note?: string },
    @CurrentUser() u: RequestUser,
  ) {
    return this.svc.verify(e, id, l, u, b.note);
  }

  @Post(':entity/:id/:lang/reject')
  reject(
    @Param('entity') e: string,
    @Param('id') id: string,
    @Param('lang') l: string,
    @Body(zod(reviewDecisionSchema)) b: { note?: string },
    @CurrentUser() u: RequestUser,
  ) {
    return this.svc.reject(e, id, l, u, b.note);
  }

  @Post(':entity/:id/:lang/ai-draft')
  aiDraft(@Param('entity') e: string, @Param('id') id: string, @Param('lang') l: string, @CurrentUser() u: RequestUser) {
    return this.svc.aiDraft(e, id, l, u);
  }
}

@Module({ controllers: [TranslationsController], providers: [TranslationsService], exports: [TranslationsService] })
export class TranslationsModule {}
