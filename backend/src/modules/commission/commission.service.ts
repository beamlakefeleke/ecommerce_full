import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

export interface ResolvedCommission {
  orderCommissionPercent: number;
  deliveryCommissionPercent: number;
  taxiCommissionPercent: number;
  /** Which rule produced it, for the order snapshot/audit. */
  source: 'store' | 'category' | 'module' | 'global' | 'default';
  ruleId: number | null;
}

interface ResolveInput {
  storeId?: number | null;
  categoryId?: number | null;
  moduleId?: number | null;
}

/**
 * Admin-set commission resolver. Precedence: store -> category -> module -> global -> 0.
 * The resolved rates are stored on the order at placement time (commission_snapshot), so
 * later admin changes never alter past orders.
 */
@Injectable()
export class CommissionService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(input: ResolveInput): Promise<ResolvedCommission> {
    const [storeRule, categoryRule, moduleRule, globalRule] = await Promise.all([
      input.storeId
        ? this.prisma.commissionRule.findFirst({
            where: { scope: 'store', storeId: input.storeId, status: true },
          })
        : null,
      input.categoryId
        ? this.prisma.commissionRule.findFirst({
            where: { scope: 'category', categoryId: input.categoryId, status: true },
          })
        : null,
      input.moduleId
        ? this.prisma.commissionRule.findFirst({
            where: { scope: 'module', moduleId: input.moduleId, status: true },
          })
        : null,
      this.prisma.commissionRule.findFirst({
        where: { scope: 'global', status: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const chosen = storeRule ?? categoryRule ?? moduleRule ?? globalRule;
    const source: ResolvedCommission['source'] = storeRule
      ? 'store'
      : categoryRule
        ? 'category'
        : moduleRule
          ? 'module'
          : globalRule
            ? 'global'
            : 'default';

    if (!chosen) {
      return {
        orderCommissionPercent: 0,
        deliveryCommissionPercent: 0,
        taxiCommissionPercent: 0,
        source,
        ruleId: null,
      };
    }
    return {
      orderCommissionPercent: Number(chosen.orderCommissionPercent),
      deliveryCommissionPercent: Number(chosen.deliveryCommissionPercent),
      taxiCommissionPercent:
        chosen.taxiCommissionPercent != null
          ? Number(chosen.taxiCommissionPercent)
          : 0,
      source,
      ruleId: chosen.id,
    };
  }

  /** Decimal helper that rounds to 2 places (money) without float drift. */
  money(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }

  percentOf(amount: number, percent: number): number {
    return Math.round(amount * percent) / 100;
  }
}
