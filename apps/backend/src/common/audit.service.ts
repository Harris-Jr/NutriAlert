import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** Who changed / verified what — required for content accountability. */
@Injectable()
export class AuditService {
  private readonly log = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  async record(
    userId: string | undefined,
    action: string,
    entity: string,
    entityId?: string,
    meta?: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: { userId, action, entity, entityId, meta: meta as object | undefined },
      });
    } catch (e) {
      this.log.warn(`Could not write audit log: ${(e as Error).message}`);
    }
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
