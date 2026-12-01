import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ActorType, AuthUser, JwtPayload } from './actor.types';

// Re-export so the many existing imports of these from './jwt.strategy' keep working.
export { ActorType, AuthUser, JwtPayload };

/**
 * Validates the bearer access token and turns its payload into an AuthUser. Works for
 * every actor type; the ActorGuard then checks the route allows that type and the
 * PermissionGuard checks any required permission.
 *
 * Role permissions for admin staff and vendor employees are NOT embedded in the token
 * (so revoking a permission takes effect immediately). The guards load them per request.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('jwt.accessSecret')!,
    });
  }

  validate(payload: JwtPayload): AuthUser {
    return {
      id: payload.sub,
      type: payload.type,
      phone: payload.phone,
      storeId: payload.storeId,
      vendorId: payload.vendorId,
      roleId: payload.roleId,
      isSuperAdmin: payload.sa ?? false,
    };
  }
}
