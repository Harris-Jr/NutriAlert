import { BadRequestException, Injectable } from '@nestjs/common';
import { CodePurpose } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { sha256, sixDigitCode } from '../common/util.js';

const TTL_MIN = 15;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 45;

/** One-time 6-digit codes for email verification, phone login and password reset. */
@Injectable()
export class CodesService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(target: string, purpose: CodePurpose): Promise<string> {
    const recent = await this.prisma.verificationCode.findFirst({
      where: { target, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (recent && Date.now() - recent.createdAt.getTime() < RESEND_SECONDS * 1000) {
      throw new BadRequestException(`Please wait ${RESEND_SECONDS} seconds before requesting a new code`);
    }
    // invalidate older codes
    await this.prisma.verificationCode.updateMany({
      where: { target, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    const code = sixDigitCode();
    await this.prisma.verificationCode.create({
      data: {
        target,
        purpose,
        codeHash: sha256(`${target}:${code}`),
        expiresAt: new Date(Date.now() + TTL_MIN * 60_000),
      },
    });
    return code;
  }

  async consume(target: string, purpose: CodePurpose, code: string): Promise<void> {
    const row = await this.prisma.verificationCode.findFirst({
      where: { target, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || row.expiresAt < new Date()) throw new BadRequestException('Code expired. Request a new one.');
    if (row.attempts >= MAX_ATTEMPTS) throw new BadRequestException('Too many attempts. Request a new code.');
    if (row.codeHash !== sha256(`${target}:${code}`)) {
      await this.prisma.verificationCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException('Incorrect code');
    }
    await this.prisma.verificationCode.update({ where: { id: row.id }, data: { consumedAt: new Date() } });
  }
}
