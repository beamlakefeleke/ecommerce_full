import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { SettingsService } from '../../../core/settings/settings.service';

/**
 * Driver earnings wallet, cash-in-hand, payout accounts and withdrawals. Earnings are
 * credited by the order state machine on delivery; cash-in-hand is the COD money the
 * driver holds until an admin collects it (admin finance). Withdrawals mirror the vendor
 * flow: requesting moves the amount from balance to pending.
 */
@Injectable()
export class DmWalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async getWallet(driverId: number): Promise<Record<string, unknown>> {
    const wallet = await this.prisma.deliveryManWallet.findUnique({
      where: { deliveryManId: driverId },
    });
    return {
      balance: wallet ? Number(wallet.balance) : 0,
      total_earning: wallet ? Number(wallet.totalEarning) : 0,
      total_withdrawn: wallet ? Number(wallet.totalWithdrawn) : 0,
      pending_withdraw: wallet ? Number(wallet.pendingWithdraw) : 0,
      cash_in_hand: wallet ? Number(wallet.collectedCash) : 0,
    };
  }

  async earnings(driverId: number): Promise<Record<string, unknown>> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfDay.getDate() - startOfDay.getDay());

    const [today, week, totalDelivered] = await Promise.all([
      this.prisma.orderTransaction.aggregate({
        where: { deliveryManId: driverId, createdAt: { gte: startOfDay } },
        _sum: { deliveryManAmount: true },
        _count: { _all: true },
      }),
      this.prisma.orderTransaction.aggregate({
        where: { deliveryManId: driverId, createdAt: { gte: startOfWeek } },
        _sum: { deliveryManAmount: true },
      }),
      this.prisma.order.count({
        where: { deliveryManId: driverId, orderStatus: 'delivered' },
      }),
    ]);
    return {
      today_earning: Number(today._sum.deliveryManAmount ?? 0),
      today_order_count: today._count._all,
      this_week_earning: Number(week._sum.deliveryManAmount ?? 0),
      total_delivered: totalDelivered,
    };
  }

  async transactions(
    driverId: number,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where = { deliveryManId: driverId };
    const [total, rows] = await Promise.all([
      this.prisma.partnerWalletTransaction.count({ where }),
      this.prisma.partnerWalletTransaction.findMany({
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
        type: t.type,
        credit: Number(t.credit),
        debit: Number(t.debit),
        balance: Number(t.balance),
        order_id: t.orderId,
        reference: t.reference,
        created_at: t.createdAt,
      })),
    };
  }

  async addPayoutAccount(
    driverId: number,
    methodId: number,
    details: Record<string, unknown>,
  ): Promise<{ message: string; id: number }> {
    const method = await this.prisma.withdrawMethod.findUnique({
      where: { id: methodId },
    });
    if (!method) {
      throw new BadRequestException({
        message: 'Unknown withdraw method',
        errors: [{ code: 'method', message: 'Unknown withdraw method' }],
      });
    }
    const account = await this.prisma.payoutAccount.create({
      data: {
        ownerType: 'delivery_man',
        deliveryManId: driverId,
        withdrawMethodId: methodId,
        details: details as Prisma.InputJsonValue,
      },
    });
    return { message: 'Payout account added', id: account.id };
  }

  async requestWithdraw(
    driverId: number,
    amount: number,
    payoutAccountId: number | null,
    note: string | null,
  ): Promise<{ message: string; id: number }> {
    if (!(amount > 0)) {
      throw new BadRequestException({
        message: 'Amount must be greater than zero',
        errors: [{ code: 'amount', message: 'Invalid amount' }],
      });
    }
    const minimum = await this.settings.getNumber('driver.min_withdraw_amount', 0);
    if (amount < minimum) {
      throw new BadRequestException({
        message: `Minimum withdrawal is ${minimum}`,
        errors: [{ code: 'amount', message: `Minimum is ${minimum}` }],
      });
    }

    const id = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.deliveryManWallet.findUnique({
        where: { deliveryManId: driverId },
      });
      const balance = wallet ? Number(wallet.balance) : 0;
      if (balance < amount) {
        throw new BadRequestException({
          message: 'Insufficient balance',
          errors: [{ code: 'amount', message: 'Insufficient balance' }],
        });
      }
      await tx.deliveryManWallet.update({
        where: { deliveryManId: driverId },
        data: {
          balance: { decrement: new Prisma.Decimal(amount) },
          pendingWithdraw: { increment: new Prisma.Decimal(amount) },
        },
      });
      const req = await tx.withdrawRequest.create({
        data: {
          ownerType: 'delivery_man',
          deliveryManId: driverId,
          payoutAccountId: payoutAccountId ?? null,
          amount: new Prisma.Decimal(amount),
          note,
          status: 'pending',
        },
      });
      await tx.partnerWalletTransaction.create({
        data: {
          ownerType: 'delivery_man',
          deliveryManId: driverId,
          type: 'withdraw',
          debit: new Prisma.Decimal(amount),
          balance: new Prisma.Decimal(balance - amount),
          withdrawRequestId: req.id,
          reference: `withdraw_${req.id}`,
        },
      });
      return req.id;
    });
    return { message: 'Withdrawal requested', id };
  }

  async getWithdrawRequests(
    driverId: number,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where = { deliveryManId: driverId };
    const [total, rows] = await Promise.all([
      this.prisma.withdrawRequest.count({ where }),
      this.prisma.withdrawRequest.findMany({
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
      data: rows.map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        status: r.status,
        note: r.note,
        admin_note: r.adminNote,
        created_at: r.createdAt,
        processed_at: r.processedAt,
      })),
    };
  }
}
