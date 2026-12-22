import {
  BadRequestException,
  Body,
  CanActivate,
  ConflictException,
  Controller,
  Delete,
  ExecutionContext,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  CLINICAL_MAX_MONTHS,
  clinicalApplicationSchema,
  clinicalDecisionSchema,
  clinicalReasonSchema,
  type ClinicalStatusDto,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';

const STATUSES = ['PENDING', 'VERIFIED', 'REJECTED', 'REVOKED', 'WITHDRAWN'] as const;

@Injectable()
export class ClinicalService {
  constructor(private readonly prisma: PrismaService) {}

  /** The approval that currently grants access, if any. */
  activeApproval(userId: string) {
    return this.prisma.clinicalVerification.findFirst({
      where: { userId, status: 'VERIFIED', validUntil: { gt: new Date() } },
      orderBy: { validUntil: 'desc' },
    });
  }

  async status(userId: string): Promise<ClinicalStatusDto> {
    const active = await this.activeApproval(userId);
    const latest = active ?? (await this.prisma.clinicalVerification.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } }));
    if (!latest) {
      return { access: false, status: 'NONE', validUntil: null, profession: null, regulator: null, reason: null, submittedAt: null };
    }
    const expired = latest.status === 'VERIFIED' && !active;
    return {
      access: !!active,
      status: expired ? 'EXPIRED' : latest.status,
      validUntil: latest.validUntil?.toISOString() ?? null,
      profession: latest.profession,
      regulator: latest.regulator,
      reason: latest.status === 'REJECTED' || latest.status === 'REVOKED' ? latest.decisionNote : null,
      submittedAt: latest.createdAt.toISOString(),
    };
  }
}

/**
 * Protects clinical features. Staff roles do not grant it: even an admin needs
 * an in-date verification of their own. Checked on every request, so expiry and
 * revocation take effect at once.
 */
@Injectable()
export class ClinicalGuard implements CanActivate {
  constructor(private readonly clinical: ClinicalService) {}
  async canActivate(ctx: ExecutionContext) {
    const user = ctx.switchToHttp().getRequest().user as RequestUser | undefined;
    if (user && (await this.clinical.activeApproval(user.id))) return true;
    throw new ForbiddenException('This area is for verified health workers.');
  }
}

/* ───────────── The applicant ───────────── */

@Controller('clinical')
export class ClinicalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clinical: ClinicalService,
  ) {}

  @Get('status')
  status(@CurrentUser() u: RequestUser) {
    return this.clinical.status(u.id);
  }

  @Post('apply')
  async apply(@Body(zod(clinicalApplicationSchema)) b: z.infer<typeof clinicalApplicationSchema>, @CurrentUser() u: RequestUser) {
    const user = await this.prisma.user.findUnique({ where: { id: u.id } });
    if (!user) throw new NotFoundException();
    // A confirmed contact lets the admin reach the applicant and ties the request to a real person.
    if (!user.emailVerifiedAt && !user.phoneVerifiedAt) {
      throw new BadRequestException('Confirm your email address or phone number first.');
    }
    const open = await this.prisma.clinicalVerification.findFirst({ where: { userId: u.id, status: 'PENDING' } });
    if (open) throw new ConflictException('Your request is already waiting to be checked.');
    const active = await this.clinical.activeApproval(u.id);
    const soon = new Date(Date.now() + 30 * 86_400_000);
    if (active && active.validUntil! > soon) throw new ConflictException('You are already verified.');
    const { consent: _consent, licenceExpiresOn, ...rest } = b;
    const row = await this.prisma.clinicalVerification.create({
      data: { ...rest, userId: u.id, licenceExpiresOn: licenceExpiresOn ? new Date(licenceExpiresOn) : null, consentAt: new Date() },
    });
    // The log records that a request was made, not the registration details.
    await this.audit.record(u.id, 'clinical.apply', 'clinicalVerification', row.id);
    return this.clinical.status(u.id);
  }

  @Delete('apply') @HttpCode(200)
  async withdraw(@CurrentUser() u: RequestUser) {
    const open = await this.prisma.clinicalVerification.findFirst({ where: { userId: u.id, status: 'PENDING' } });
    if (!open) throw new NotFoundException('No request to withdraw.');
    await this.prisma.clinicalVerification.update({ where: { id: open.id }, data: { status: 'WITHDRAWN' } });
    await this.audit.record(u.id, 'clinical.withdraw', 'clinicalVerification', open.id);
    return this.clinical.status(u.id);
  }

  /** Lets the app know whether to show clinical tools. Guarded like every clinical endpoint. */
  @UseGuards(ClinicalGuard) @Get('access')
  access() {
    return { ok: true };
  }
}

/* ───────────── Admin checks ───────────── */

@Controller('admin/clinical')
@Roles('ADMIN')
export class ClinicalAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(@Query() q: { status?: string; page?: string; pageSize?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const status = (STATUSES as readonly string[]).includes(q.status ?? '') ? (q.status as (typeof STATUSES)[number]) : undefined;
    const where = { status };
    const [rows, total] = await Promise.all([
      this.prisma.clinicalVerification.findMany({
        where,
        skip,
        take,
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        include: { user: { select: { email: true, phone: true, name: true, emailVerifiedAt: true, phoneVerifiedAt: true } } },
      }),
      this.prisma.clinicalVerification.count({ where }),
    ]);
    const now = Date.now();
    return {
      items: rows.map((r) => ({
        ...r,
        expired: r.status === 'VERIFIED' && !!r.validUntil && r.validUntil.getTime() <= now,
      })),
      total,
      page,
      pageSize,
    };
  }

  @Post(':id/approve') @HttpCode(200)
  async approve(@Param('id') id: string, @Body(zod(clinicalDecisionSchema)) b: z.infer<typeof clinicalDecisionSchema>, @CurrentUser() u: RequestUser) {
    const row = await this.pending(id);
    // Access lasts to the end of the chosen day in Zambia (UTC+2, no daylight saving).
    const until = new Date(`${b.validUntil}T23:59:59+02:00`);
    const max = new Date();
    max.setMonth(max.getMonth() + CLINICAL_MAX_MONTHS);
    if (until.getTime() <= Date.now()) throw new BadRequestException('Choose a date in the future.');
    if (until > max) throw new BadRequestException(`Approvals last at most ${CLINICAL_MAX_MONTHS} months. Re-check after the practising certificate is renewed.`);
    if (row.userId === u.id) throw new ForbiddenException('Another admin must check your own request.');
    await this.prisma.$transaction([
      // A new approval replaces any older one.
      this.prisma.clinicalVerification.updateMany({
        where: { userId: row.userId, status: 'VERIFIED', id: { not: id } },
        data: { status: 'REVOKED', decisionNote: 'Replaced by a newer verification.', decidedById: u.id, decidedAt: new Date() },
      }),
      this.prisma.clinicalVerification.update({
        where: { id },
        data: { status: 'VERIFIED', method: b.method, validUntil: until, decisionNote: b.note || null, decidedById: u.id, decidedAt: new Date() },
      }),
    ]);
    await this.audit.record(u.id, 'clinical.approve', 'clinicalVerification', id, { method: b.method, validUntil: b.validUntil });
    return { ok: true };
  }

  @Post(':id/reject') @HttpCode(200)
  async reject(@Param('id') id: string, @Body(zod(clinicalReasonSchema)) b: z.infer<typeof clinicalReasonSchema>, @CurrentUser() u: RequestUser) {
    await this.pending(id);
    await this.prisma.clinicalVerification.update({
      where: { id },
      data: { status: 'REJECTED', decisionNote: b.reason, decidedById: u.id, decidedAt: new Date() },
    });
    await this.audit.record(u.id, 'clinical.reject', 'clinicalVerification', id);
    return { ok: true };
  }

  @Post(':id/revoke') @HttpCode(200)
  async revoke(@Param('id') id: string, @Body(zod(clinicalReasonSchema)) b: z.infer<typeof clinicalReasonSchema>, @CurrentUser() u: RequestUser) {
    const row = await this.prisma.clinicalVerification.findUnique({ where: { id } });
    if (!row || row.status !== 'VERIFIED') throw new BadRequestException('Only verified access can be revoked.');
    await this.prisma.clinicalVerification.update({
      where: { id },
      data: { status: 'REVOKED', decisionNote: b.reason, decidedById: u.id, decidedAt: new Date() },
    });
    await this.audit.record(u.id, 'clinical.revoke', 'clinicalVerification', id);
    return { ok: true };
  }

  private async pending(id: string) {
    const row = await this.prisma.clinicalVerification.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    if (row.status !== 'PENDING') throw new BadRequestException('This request has already been decided.');
    return row;
  }
}

@Module({
  controllers: [ClinicalController, ClinicalAdminController],
  providers: [ClinicalService, ClinicalGuard],
  exports: [ClinicalService, ClinicalGuard],
})
export class ClinicalModule {}
