import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CodePurpose } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { sha256, sixDigitCode } from '../common/util.js';

const TTL_MIN = 15;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 45;
/** Per phone number or email, whatever address the request comes from. */
const MAX_PER_HOUR = 5;
const MAX_PER_DAY = 10;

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
    // Cap codes per address so rotating IPs can't flood one number (or run up SMS costs).
    const [hour, day] = await Promise.all([
      this.prisma.verificationCode.count({ where: { target, createdAt: { gte: new Date(Date.now() - 3_600_000) } } }),
      this.prisma.verificationCode.count({ where: { target, createdAt: { gte: new Date(Date.now() - 86_400_000) } } }),
    ]);
    if (hour >= MAX_PER_HOUR || day >= MAX_PER_DAY) {
      throw new HttpException('Too many codes requested. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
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
    // Count the attempt before checking it, atomically, so parallel guesses can't exceed the limit.
    const counted = await this.prisma.verificationCode.updateMany({
      where: { id: row.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (!counted.count) throw new BadRequestException('Too many attempts. Request a new code.');
    if (row.codeHash !== sha256(`${target}:${code}`)) throw new BadRequestException('Incorrect code');
    // A code works once, even if two requests arrive together.
    const used = await this.prisma.verificationCode.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (!used.count) throw new BadRequestException('Code expired. Request a new one.');
  }
}
