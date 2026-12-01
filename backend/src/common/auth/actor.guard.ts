import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_OPTIONAL_AUTH, IS_PUBLIC } from './auth.decorators';
import { ALLOWED_ACTORS } from './actor.decorator';
import { ActorType, AuthUser } from './actor.types';

const DEFAULT_ACTORS: ActorType[] = ['customer'];

/**
 * Global authentication + actor-type guard. Replaces the customer-only JwtAuthGuard.
 *
 * - @Public()        -> no token needed.
 * - @OptionalAuth()  -> token parsed if present; absence does not 401 (guest-or-customer
 *                       endpoints). An actor mismatch still 403s when a token IS present.
 * - otherwise        -> a valid token is required and its `type` must be in the route's
 *                       @Actor(...) list. With no @Actor, only `customer` is allowed, so
 *                       every existing customer route is unchanged and non-customer tokens
 *                       are rejected there.
 */
@Injectable()
export class ActorGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }

  handleRequest<TUser = AuthUser>(
    err: unknown,
    user: TUser,
    _info: unknown,
    context: ExecutionContext,
  ): TUser {
    const optional = this.reflector.getAllAndOverride<boolean>(
      IS_OPTIONAL_AUTH,
      [context.getHandler(), context.getClass()],
    );

    if (!user) {
      if (optional) return undefined as TUser;
      throw err instanceof Error ? err : new UnauthorizedException();
    }

    const allowed =
      this.reflector.getAllAndOverride<ActorType[]>(ALLOWED_ACTORS, [
        context.getHandler(),
        context.getClass(),
      ]) ?? DEFAULT_ACTORS;

    const actor = user as unknown as AuthUser;
    const ok =
      allowed.includes(actor.type) ||
      // vendor_employee satisfies a route that allows 'vendor'.
      (actor.type === 'vendor_employee' && allowed.includes('vendor'));

    if (!ok) {
      if (optional && actor.type === 'customer') {
        // An optional-auth customer endpoint called by a customer: fine.
        return user;
      }
      throw new ForbiddenException({
        message: 'This account type cannot access this resource',
        errors: [{ code: 'forbidden', message: 'Wrong account type' }],
      });
    }

    return user;
  }
}
