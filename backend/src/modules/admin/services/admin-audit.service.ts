import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Writes an entry to admin_audit_logs for every consequential admin action (approve,
 * reject, permanent delete, commission change, refund, payout, settings change ...).
 * Append-only; a write failure is logged, never thrown, so auditing can't break the
 * action it records.
 */
@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(params: {
    adminId: number | null;
    action: string;
    subjectType?: string;
    subjectId?: string | number;
    before?: unknown;
    after?: unknown;
    ip?: string;
    userAgent?: string;
  }): Promise<void> {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          adminId: params.adminId,
          action: params.action,
          subjectType: params.subjectType ?? null,
          subjectId:
            params.subjectId != null ? String(params.subjectId) : null,
          before: (params.before ?? undefined) as Prisma.InputJsonValue,
          after: (params.after ?? undefined) as Prisma.InputJsonValue,
          ip: params.ip ?? null,
          userAgent: params.userAgent ?? null,
        },
      });
    } catch (err) {
      this.logger.warn(`audit write failed: ${(err as Error).message}`);
    }
  }

  async list(
    offset: number,
    limit: number,
    filter: { adminId?: number; action?: string } = {},
  ): Promise<Record<string, unknown>> {
    const where: Prisma.AdminAuditLogWhereInput = {
      ...(filter.adminId ? { adminId: filter.adminId } : {}),
      ...(filter.action ? { action: filter.action } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.adminAuditLog.count({ where }),
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((r) => ({
        id: r.id,
        admin_id: r.adminId,
        action: r.action,
        subject_type: r.subjectType,
        subject_id: r.subjectId,
        ip: r.ip,
        created_at: r.createdAt,
      })),
    };
  }
}
