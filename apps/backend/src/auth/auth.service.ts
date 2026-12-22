import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { AuthTokens, AuthUser } from '@nutrialert/shared';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { SmsService } from '../sms/sms.service.js';
import { AuditService } from '../common/audit.service.js';
import { CodesService } from './codes.service.js';
import { randomToken, sha256 } from '../common/util.js';
import { env } from '../config/env.js';

export const toAuthUser = (u: User): AuthUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  preferredLanguage: u.preferredLanguage,
  emailVerified: !!u.emailVerifiedAt,
  phoneVerified: !!u.phoneVerifiedAt,
  consentStorePhotos: u.consentStorePhotos,
  alertsOptIn: u.alertsOptIn,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly codes: CodesService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
  ) {}

  /* ---------- Email + password ---------- */

  async registerEmail(input: { name: string; email: string; password: string; preferredLanguage: string }) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing?.emailVerifiedAt) throw new ConflictException('An account with this email already exists');
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: { name: input.name, passwordHash, preferredLanguage: input.preferredLanguage },
        })
      : await this.prisma.user.create({
          data: {
            name: input.name,
            email: input.email,
            passwordHash,
            preferredLanguage: input.preferredLanguage,
            consentAt: new Date(),
          },
        });
    const code = await this.codes.issue(user.email!, 'EMAIL_VERIFY');
    await this.mail.sendCode(user.email!, code, 'verify');
    return { ok: true, message: 'We sent a 6-digit code to your email.' };
  }

  async resendEmailCode(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt) {
      const code = await this.codes.issue(email, 'EMAIL_VERIFY');
      await this.mail.sendCode(email, code, 'verify');
    }
    return { ok: true };
  }

  async verifyEmail(email: string, code: string, userAgent?: string): Promise<AuthTokens> {
    await this.codes.consume(email, 'EMAIL_VERIFY', code);
    const user = await this.prisma.user.update({
      where: { email },
      data: { emailVerifiedAt: new Date(), lastLoginAt: new Date() },
    });
    return this.issueTokens(user, userAgent);
  }

  async loginEmail(email: string, password: string, userAgent?: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Incorrect email or password');
    }
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({ message: 'Please verify your email first', code: 'EMAIL_NOT_VERIFIED' });
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issueTokens(user, userAgent);
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const code = await this.codes.issue(email, 'PASSWORD_RESET');
      await this.mail.sendCode(email, code, 'reset');
    }
    // Same response either way so accounts can't be discovered.
    return { ok: true, message: 'If that email has an account, a reset code was sent.' };
  }

  async resetPassword(email: string, code: string, password: string) {
    await this.codes.consume(email, 'PASSWORD_RESET', code);
    const user = await this.prisma.user.update({
      where: { email },
      data: { passwordHash: await bcrypt.hash(password, 12), emailVerifiedAt: new Date() },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  /* ---------- Phone + SMS code ---------- */

  async requestPhoneOtp(phone: string) {
    const code = await this.codes.issue(phone, 'PHONE_LOGIN');
    await this.sms.send(phone, `${code} is your ${env.APP_NAME} code. It expires in 15 minutes.`);
    return { ok: true, message: 'We sent a 6-digit code by SMS.' };
  }

  async verifyPhoneOtp(
    input: { phone: string; code: string; name?: string; preferredLanguage?: string },
    userAgent?: string,
  ): Promise<AuthTokens & { isNew: boolean }> {
    await this.codes.consume(input.phone, 'PHONE_LOGIN', input.code);
    const existing = await this.prisma.user.findUnique({ where: { phone: input.phone } });
    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: { phoneVerifiedAt: existing.phoneVerifiedAt ?? new Date(), lastLoginAt: new Date() },
        })
      : await this.prisma.user.create({
          data: {
            phone: input.phone,
            name: input.name || null,
            preferredLanguage: input.preferredLanguage || 'en',
            phoneVerifiedAt: new Date(),
            lastLoginAt: new Date(),
            consentAt: new Date(),
          },
        });
    return { ...(await this.issueTokens(user, userAgent)), isNew: !existing };
  }

  /* ---------- Tokens ---------- */

  async issueTokens(user: User, userAgent?: string): Promise<AuthTokens> {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    const refreshToken = randomToken();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        userAgent: userAgent?.slice(0, 200),
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86_400_000),
      },
    });
    return { accessToken, refreshToken, user: toAuthUser(user) };
  }

  /** Rotating refresh: each refresh token works once. Reuse revokes the whole family. */
  async refresh(refreshToken: string, userAgent?: string): Promise<AuthTokens> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: true },
    });
    if (!row) throw new UnauthorizedException('Invalid session');
    if (row.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(row.userId, 'auth.refresh_reuse', 'user', row.userId);
      throw new UnauthorizedException('Session revoked, please sign in again');
    }
    if (row.expiresAt < new Date()) throw new UnauthorizedException('Session expired');
    await this.prisma.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    return this.issueTokens(row.user, userAgent);
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash && !(await bcrypt.compare(current, user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, 12) } });
    return { ok: true };
  }
}
