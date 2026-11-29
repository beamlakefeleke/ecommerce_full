import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

/**
 * The Flutter client (Laravel convention) sends some updates as POST with a
 * `_method: "put" | "patch" | "delete"` field in the body. Rewrite the HTTP method so
 * the matching controller handler receives it, then strip the override field.
 *
 * Examples from the client:
 *   POST /customer/cm-firebase-token { "_method": "put", ... }
 *   POST /auth/reset-password        { "_method": "put", ... }
 */
@Injectable()
export class MethodOverrideMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    if (req.method === 'POST' && req.body && typeof req.body === 'object') {
      const override = (req.body as Record<string, unknown>)._method;
      if (typeof override === 'string') {
        const verb = override.toUpperCase();
        if (['PUT', 'PATCH', 'DELETE'].includes(verb)) {
          req.method = verb;
        }
        delete (req.body as Record<string, unknown>)._method;
      }
    }
    next();
  }
}
