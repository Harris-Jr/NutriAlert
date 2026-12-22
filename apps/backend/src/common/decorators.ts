import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@nutrialert/shared';

export const IS_PUBLIC = 'isPublic';
export const OPTIONAL_AUTH = 'optionalAuth';
export const ROLES_KEY = 'roles';

/** No token needed. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Works for guests; attaches the user when a valid token is sent. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH, true);
/** Restrict to the given roles (ADMIN always passes). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export interface RequestUser {
  id: string;
  role: Role;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestUser | undefined =>
    ctx.switchToHttp().getRequest().user,
);

/** Language requested by the client: ?lang=bem, else Accept-Language, else English. */
export const Lang = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest();
  const q = typeof req.query?.lang === 'string' ? req.query.lang : undefined;
  const header = (req.headers['x-app-language'] as string | undefined) ?? undefined;
  return (q || header || 'en').toLowerCase().slice(0, 8);
});
