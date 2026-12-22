import { Body, Controller, Delete, Get, HttpCode, Module, Patch } from '@nestjs/common';
import { z } from 'zod';
import { updateProfileSchema } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { toAuthUser } from '../auth/auth.service.js';

/** The signed-in user's own account — including Data Protection Act rights (access, erasure). */
@Controller('me')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async me(@CurrentUser() u: RequestUser) {
    return toAuthUser(await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } }));
  }

  @Patch()
  async update(@CurrentUser() u: RequestUser, @Body(zod(updateProfileSchema)) b: z.infer<typeof updateProfileSchema>) {
    const user = await this.prisma.user.update({ where: { id: u.id }, data: b });
    if (b.preferredLanguage) {
      await this.prisma.pushToken.updateMany({ where: { userId: u.id }, data: { language: b.preferredLanguage } });
    }
    if (b.consentStorePhotos === false) await this.deleteStoredPhotos(u.id);
    return toAuthUser(user);
  }

  /** Right of access: everything we hold about the user, as JSON. */
  @Get('export')
  async export(@CurrentUser() u: RequestUser) {
    const [user, attempts, reads, scans, devices, clinical] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: u.id } }),
      this.prisma.quizAttempt.findMany({ where: { userId: u.id }, include: { answers: true } }),
      this.prisma.articleRead.findMany({ where: { userId: u.id } }),
      this.prisma.scan.findMany({ where: { userId: u.id } }),
      this.prisma.pushToken.findMany({ where: { userId: u.id }, select: { platform: true, createdAt: true } }),
      this.prisma.clinicalVerification.findMany({
        where: { userId: u.id },
        // Everything the person gave us and the outcome; not which admin decided.
        omit: { decidedById: true },
      }),
    ]);
    const { passwordHash: _ignored, ...profile } = user;
    return { exportedAt: new Date().toISOString(), profile, quizAttempts: attempts, articlesRead: reads, scans, devices, healthWorkerVerification: clinical };
  }

  /** Right to erasure. */
  @Delete() @HttpCode(200)
  async remove(@CurrentUser() u: RequestUser) {
    await this.deleteStoredPhotos(u.id);
    await this.audit.record(undefined, 'user.self_delete', 'user', u.id);
    await this.prisma.user.delete({ where: { id: u.id } });
    return { ok: true };
  }

  private async deleteStoredPhotos(userId: string) {
    const scans = await this.prisma.scan.findMany({ where: { userId, imageKey: { not: null } } });
    for (const s of scans) await this.storage.remove(s.imageKey!);
    await this.prisma.scan.updateMany({ where: { userId }, data: { imageKey: null } });
  }
}

@Module({ controllers: [UsersController] })
export class UsersModule {}
