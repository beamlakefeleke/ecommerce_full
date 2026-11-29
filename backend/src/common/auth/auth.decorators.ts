import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from './jwt.strategy';

export const IS_PUBLIC = 'isPublic';
export const IS_OPTIONAL_AUTH = 'isOptionalAuth';

/** Route is reachable without a token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Token is parsed if present, but absence does not 401. */
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const req = ctx.switchToHttp().getRequest<Request>();
    return req.user as AuthUser | undefined;
  },
);
