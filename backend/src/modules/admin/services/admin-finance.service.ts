import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommissionScope, Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin finance: commission rules (global/module/category/store), withdrawal approval and
 * payout, cash collection from drivers, and order-transaction listing. Approving a
 * withdrawal moves the amount from pending to total-withdrawn; rejecting returns it to
 * the partner's balance. Collecting cash reduces a driver's cash-in-hand.
 */
@Injectable()
export class AdminFinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- commission rules ----

  async listCommissionRules(): Promise<unknown[]> {
    const rows = await this.prisma.commissionRule.findMany({
      orderBy: [{ scope: 'asc' }, { id: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      scope: r.scope,
      module_id: r.moduleId,
      category_id: r.categoryId,
      store_id: r.storeId,
      order_commission_percent: Number(r.orderCommissionPercent),
      delivery_commission_percent: Number(r.deliveryCommissionPercent),
      taxi_commission_percent:
        r.taxiCommissionPercent != null ? Number(r.taxiCommissionPercent) : null,
      status: r.status,
    }));
  }

  async upsertCommissionRule(
    adminId: number,
    body: {
      scope: CommissionScope;
      module_id?: number;
      category_id?: number;
      store_id?: number;
      order_commission_percent: number;
      delivery_commission_percent?: number;
      taxi_commission_percent?: number;
    },
  ): Promise<{ message: string; id: number }> {
    this.assertScope(body);
    const key: Prisma.CommissionRuleWhereInput = {
      scope: body.scope,
      moduleId: body.module_id ?? null,
      categoryId: body.category_id ?? null,
      storeId: body.store_id ?? null,
    };
    const existing = await this.prisma.commissionRule.findFirst({ where: key });
    const data = {
      orderCommissionPercent: new Prisma.Decimal(body.order_commission_percent),
      deliveryCommissionPercent: new Prisma.Decimal(
        body.delivery_commission_percent ?? 0,
      ),
      taxiCommissionPercent:
        body.taxi_commission_percent != null
          ? new Prisma.Decimal(body.taxi_commission_percent)
          : null,
      updatedById: adminId,
    };
    const rule = existing
      ? await this.prisma.commissionRule.update({
          where: { id: existing.id },
          data,
        })
      : await this.prisma.commissionRule.create({
          data: {
            scope: body.scope,
            moduleId: body.module_id ?? null,
            categoryId: body.category_id ?? null,
            storeId: body.store_id ?? null,
            createdById: adminId,
            ...data,
          },
        });
    await this.audit.record({
      adminId,
      action: 'commission.upsert',
      subjectType: 'commission_rule',
      subjectId: rule.id,
      after: body,
    });
    return { message: 'Commission rule saved', id: rule.id };
  }

  async deleteCommissionRule(
    adminId: number,
    id: number,
  ): Promise<{ message: string }> {
    const rule = await this.prisma.commissionRule.findUnique({ where: { id } });
    if (!rule) {
      throw new NotFoundException({
        message: 'Rule not found',
        errors: [{ code: 'not_found', message: 'Rule not found' }],
      });
    }
    if (rule.scope === 'global') {
      throw new BadRequestException({
        message: 'The global commission rule cannot be deleted',
        errors: [{ code: 'commission', message: 'Cannot delete global rule' }],
      });
    }
    await this.prisma.commissionRule.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'commission.delete',
      subjectType: 'commission_rule',
      subjectId: id,
    });
    return { message: 'Commission rule deleted' };
  }

  // ---- withdrawals ----

  async listWithdrawals(
    status: string | undefined,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.WithdrawRequestWhereInput = status
      ? { status: status as never }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.withdrawRequest.count({ where }),
      this.prisma.withdrawRequest.findMany({
        where,
        include: { payoutAccount: { include: { withdrawMethod: true } } },
        orderBy: { id: 'desc' },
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
        owner_type: r.ownerType,
        vendor_id: r.vendorId,
        delivery_man_id: r.deliveryManId,
        amount: Number(r.amount),
        status: r.status,
        method: r.payoutAccount?.withdrawMethod.methodName ?? null,
        account_details: r.payoutAccount?.details ?? null,
        note: r.note,
        created_at: r.createdAt,
      })),
    };
  }

  async decideWithdrawal(
    adminId: number,
    id: number,
    decision: 'approve' | 'reject' | 'paid',
    opts: { adminNote?: string; transactionRef?: string },
  ): Promise<{ message: string }> {
    const request = await this.prisma.withdrawRequest.findUnique({
      where: { id },
    });
    if (!request) {
      throw new NotFoundException({
        message: 'Withdrawal not found',
        errors: [{ code: 'not_found', message: 'Withdrawal not found' }],
      });
    }
    if (request.status !== 'pending' && decision !== 'paid') {
      throw new BadRequestException({
        message: 'This withdrawal has already been decided',
        errors: [{ code: 'withdraw', message: 'Already decided' }],
      });
    }

    const amount = Number(request.amount);
    const isVendor = request.ownerType === 'vendor';

    await this.prisma.$transaction(async (tx) => {
      if (decision === 'reject') {
        // Return the held amount to the partner's balance.
        if (isVendor && request.vendorId) {
          await tx.vendorWallet.update({
            where: { vendorId: request.vendorId },
            data: {
              balance: { increment: new Prisma.Decimal(amount) },
              pendingWithdraw: { decrement: new Prisma.Decimal(amount) },
            },
          });
          await tx.partnerWalletTransaction.create({
            data: {
              ownerType: 'vendor',
              vendorId: request.vendorId,
              type: 'withdraw_reversal',
              credit: new Prisma.Decimal(amount),
              balance: new Prisma.Decimal(0),
              withdrawRequestId: id,
              reference: `withdraw_reversal_${id}`,
            },
          });
        } else if (request.deliveryManId) {
          await tx.deliveryManWallet.update({
            where: { deliveryManId: request.deliveryManId },
            data: {
              balance: { increment: new Prisma.Decimal(amount) },
              pendingWithdraw: { decrement: new Prisma.Decimal(amount) },
            },
          });
          await tx.partnerWalletTransaction.create({
            data: {
              ownerType: 'delivery_man',
              deliveryManId: request.deliveryManId,
              type: 'withdraw_reversal',
              credit: new Prisma.Decimal(amount),
              balance: new Prisma.Decimal(0),
              withdrawRequestId: id,
              reference: `withdraw_reversal_${id}`,
            },
          });
        }
        await tx.withdrawRequest.update({
          where: { id },
          data: {
            status: 'rejected',
            adminNote: opts.adminNote,
            processedById: adminId,
            processedAt: new Date(),
          },
        });
      } else {
        // approve or paid: move pending -> total withdrawn.
        const newStatus = decision === 'paid' ? 'paid' : 'approved';
        if (decision === 'paid') {
          if (isVendor && request.vendorId) {
            await tx.vendorWallet.update({
              where: { vendorId: request.vendorId },
              data: {
                pendingWithdraw: { decrement: new Prisma.Decimal(amount) },
                totalWithdrawn: { increment: new Prisma.Decimal(amount) },
              },
            });
          } else if (request.deliveryManId) {
            await tx.deliveryManWallet.update({
              where: { deliveryManId: request.deliveryManId },
              data: {
                pendingWithdraw: { decrement: new Prisma.Decimal(amount) },
                totalWithdrawn: { increment: new Prisma.Decimal(amount) },
              },
            });
          }
        }
        await tx.withdrawRequest.update({
          where: { id },
          data: {
            status: newStatus,
            adminNote: opts.adminNote,
            transactionRef: opts.transactionRef,
            processedById: adminId,
            processedAt: new Date(),
          },
        });
      }
    });

    await this.audit.record({
      adminId,
      action: `withdraw.${decision}`,
      subjectType: 'withdraw_request',
      subjectId: id,
    });
    return { message: `Withdrawal ${decision}` };
  }

  // ---- cash collection from drivers ----

  async collectCash(
    adminId: number,
    driverId: number,
    amount: number,
    method: string,
    reference: string | null,
  ): Promise<{ message: string }> {
    if (!(amount > 0)) {
      throw new BadRequestException({
        message: 'Amount must be greater than zero',
        errors: [{ code: 'amount', message: 'Invalid amount' }],
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.deliveryManWallet.findUnique({
        where: { deliveryManId: driverId },
      });
      const held = wallet ? Number(wallet.collectedCash) : 0;
      if (amount > held) {
        throw new BadRequestException({
          message: 'Amount exceeds the driver’s cash in hand',
          errors: [{ code: 'amount', message: 'Exceeds cash in hand' }],
        });
      }
      await tx.deliveryManWallet.update({
        where: { deliveryManId: driverId },
        data: { collectedCash: { decrement: new Prisma.Decimal(amount) } },
      });
      await tx.cashCollection.create({
        data: {
          deliveryManId: driverId,
          amount: new Prisma.Decimal(amount),
          method,
          reference,
          collectedById: adminId,
        },
      });
      await tx.partnerWalletTransaction.create({
        data: {
          ownerType: 'delivery_man',
          deliveryManId: driverId,
          type: 'cash_collected',
          debit: new Prisma.Decimal(amount),
          balance: new Prisma.Decimal(0),
          reference: reference ?? 'cash_collection',
          createdById: adminId,
        },
      });
    });
    await this.audit.record({
      adminId,
      action: 'driver.cash_collected',
      subjectType: 'delivery_man',
      subjectId: driverId,
      after: { amount, method },
    });
    return { message: 'Cash collected' };
  }

  async listTransactions(
    offset: number,
    limit = 20,
    filter: { storeId?: number; deliveryManId?: number } = {},
  ): Promise<Record<string, unknown>> {
    const where: Prisma.OrderTransactionWhereInput = {
      ...(filter.storeId ? { storeId: filter.storeId } : {}),
      ...(filter.deliveryManId ? { deliveryManId: filter.deliveryManId } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.orderTransaction.count({ where }),
      this.prisma.orderTransaction.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((t) => ({
        id: t.id,
        order_id: t.orderId,
        store_id: t.storeId,
        delivery_man_id: t.deliveryManId,
        order_amount: Number(t.orderAmount),
        admin_commission: Number(t.adminCommission),
        delivery_commission: Number(t.deliveryCommission),
        store_amount: Number(t.storeAmount),
        delivery_man_amount: Number(t.deliveryManAmount),
        payment_method: t.paymentMethod,
        created_at: t.createdAt,
      })),
    };
  }

  private assertScope(body: {
    scope: CommissionScope;
    module_id?: number;
    category_id?: number;
    store_id?: number;
  }): void {
    const ok =
      (body.scope === 'global' && !body.module_id && !body.category_id && !body.store_id) ||
      (body.scope === 'module' && !!body.module_id) ||
      (body.scope === 'category' && !!body.category_id) ||
      (body.scope === 'store' && !!body.store_id);
    if (!ok) {
      throw new BadRequestException({
        message: 'Commission scope and target do not match',
        errors: [{ code: 'scope', message: 'Invalid scope/target' }],
      });
    }
  }
}
