import { BadRequestException, Body, Controller, ForbiddenException, Get, Module, Param, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { ROLES, roleUpdateSchema, STAFF_ROLES } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';
import { env } from '../config/env.js';

@Controller('admin')
@Roles(...STAFF_ROLES)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  async stats() {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const p = this.prisma;
    const [users, newUsers, articles, questions, questionsPublished, alerts, scans30, attempts30, pending, unknownIngredients, pendingImports] =
      await Promise.all([
        p.user.count(),
        p.user.count({ where: { createdAt: { gte: since } } }),
        p.article.groupBy({ by: ['status'], _count: true }),
        p.question.count(),
        p.question.count({ where: { status: 'PUBLISHED' } }),
        p.alert.count({ where: { status: 'PUBLISHED' } }),
        p.scan.groupBy({ by: ['type'], where: { createdAt: { gte: since } }, _count: true }),
        p.quizAttempt.count({ where: { startedAt: { gte: since } } }),
        Promise.all([
          p.articleTranslation.count({ where: { status: 'PENDING_REVIEW' } }),
          p.questionTranslation.count({ where: { status: 'PENDING_REVIEW' } }),
          p.alertTranslation.count({ where: { status: 'PENDING_REVIEW' } }),
          p.categoryTranslation.count({ where: { status: 'PENDING_REVIEW' } }),
          p.ingredientTranslation.count({ where: { status: 'PENDING_REVIEW' } }),
          p.foodName.count({ where: { status: 'PENDING_REVIEW' } }),
          p.uiString.count({ where: { status: 'PENDING_REVIEW' } }),
        ]).then((n) => n.reduce((a, b) => a + b, 0)),
        p.unknownIngredient.count({ where: { dismissed: false } }),
        p.alertImport.count({ where: { status: 'PENDING' } }),
      ]);
    return {
      users,
      newUsers30d: newUsers,
      articles: Object.fromEntries(articles.map((a) => [a.status, a._count])),
      questions: { total: questions, published: questionsPublished, target: 400 },
      alertsLive: alerts,
      scans30d: Object.fromEntries(scans30.map((s) => [s.type, s._count])),
      quizAttempts30d: attempts30,
      pendingReview: pending,
      unknownIngredients,
      pendingImports,
      aiProvider: env.AI_PROVIDER,
    };
  }

  /** Everyone's contact details: administrators only. */
  @Roles('ADMIN') @Get('users')
  async users(@Query() q: { page?: string; pageSize?: string; q?: string; role?: string }) {
    if (q.role && !(ROLES as readonly string[]).includes(q.role)) throw new BadRequestException('Unknown role');
    const { skip, take, page, pageSize } = pageParams(q);
    const where = {
      ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' as const } }, { phone: { contains: q.q } }, { name: { contains: q.q, mode: 'insensitive' as const } }] } : {}),
      ...(q.role ? { role: q.role as 'USER' } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, phone: true, role: true, preferredLanguage: true, createdAt: true, lastLoginAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  @Roles('ADMIN') @Patch('users/:id/role')
  async setRole(@Param('id') id: string, @Body(zod(roleUpdateSchema)) b: z.infer<typeof roleUpdateSchema>, @CurrentUser() u: RequestUser) {
    if (id === u.id) throw new ForbiddenException('You cannot change your own role');
    const user = await this.prisma.user.update({ where: { id }, data: { role: b.role }, select: { id: true, role: true } });
    // Force re-login so the new role takes effect.
    await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.record(u.id, 'user.role', 'user', id, { role: b.role });
    return user;
  }

  /** Who did what, including people's names: administrators only. */
  @Roles('ADMIN') @Get('audit')
  async auditLog(@Query() q: { page?: string; pageSize?: string; entity?: string; entityId?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = { entity: q.entity || undefined, entityId: q.entityId || undefined };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true, email: true } } } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }
}

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public() @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true, time: new Date().toISOString() };
  }
}

@Module({ controllers: [AdminController, HealthController] })
export class AdminModule {}
