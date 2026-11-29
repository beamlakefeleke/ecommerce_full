import {
  createParamDecorator,
  ExecutionContext,
  Injectable,
  NestMiddleware,
} from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

/**
 * Request-scoped context parsed from the custom headers the Flutter ApiClient always
 * sends (see ApiClient.updateHeader):
 *   zoneId        -> JSON array of zone ids, e.g. "[1,3]"
 *   moduleId      -> active module id
 *   latitude / longitude -> current user location
 *   X-localization -> language code
 */
export interface ZoneContext {
  zoneIds: number[];
  moduleId: number | null;
  latitude: number | null;
  longitude: number | null;
  localization: string;
}

export const ZONE_CONTEXT_KEY = 'zoneContext';

function parseZoneIds(raw: unknown): number[] {
  if (typeof raw !== 'string' || raw.length === 0) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n));
    }
  } catch {
    // tolerate a bare "1" or "1,2"
    return raw
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((n) => Number.isFinite(n));
  }
  return [];
}

function parseNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

@Injectable()
export class ZoneContextMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const ctx: ZoneContext = {
      zoneIds: parseZoneIds(req.headers['zoneid']),
      moduleId: parseNumber(req.headers['moduleid']),
      latitude: parseNumber(req.headers['latitude']),
      longitude: parseNumber(req.headers['longitude']),
      localization:
        (req.headers['x-localization'] as string | undefined) ?? 'en',
    };
    (req as Request & Record<string, unknown>)[ZONE_CONTEXT_KEY] = ctx;
    next();
  }
}

export const ZoneCtx = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ZoneContext => {
    const req = ctx.switchToHttp().getRequest<Request>();
    return (
      ((req as Request & Record<string, unknown>)[ZONE_CONTEXT_KEY] as
        | ZoneContext
        | undefined) ?? {
        zoneIds: [],
        moduleId: null,
        latitude: null,
        longitude: null,
        localization: 'en',
      }
    );
  },
);
