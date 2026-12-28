import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@nutrialert/shared';
import { IS_PUBLIC, OPTIONAL_AUTH, ROLES_KEY } from './decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Global guard: verifies the Bearer JWT unless the route is @Public().
 * The role comes from the database on every request, not from the token, so a
 * demotion or a deleted account takes effect at once instead of when the
 * 15-minute token runs out.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets);
    const optional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH, targets);
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; role: Role }>(token, { algorithms: ['HS256'] });
        const current = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true } });
        if (!current) throw new Error('account no longer exists');
        req.user = { id: current.id, role: current.role };
      } catch {
        if (!isPublic && !optional) throw new UnauthorizedException('Session expired');
      }
    }
    if (isPublic || optional) return true;
    if (!req.user) throw new UnauthorizedException();
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest().user;
    if (!user) throw new UnauthorizedException();
    if (user.role === 'ADMIN' || roles.includes(user.role)) return true;
    throw new ForbiddenException('You do not have permission for this action');
  }
}
