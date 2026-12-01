import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { SettingsService } from '../../../core/settings/settings.service';

/**
 * Vendor earnings wallet, payout accounts and withdrawal requests. Balance is credited by
 * the order state machine on delivery; the vendor can request a withdrawal (admin
 * approves/pays in the finance module). A request moves the amount from `balance` to
 * `pendingWithdraw` so it cannot be requested twice.
 */
@Injectable()
export class VendorWalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async getWallet(vendorId: number): Promise<Record<string, unknown>> {
    const wallet = await this.prisma.vendorWallet.findUnique({
      where: { vendorId },
    });
    return {
      balance: wallet ? Number(wallet.balance) : 0,
      total_earning: wallet ? Number(wallet.totalEarning) : 0,
      total_withdrawn: wallet ? Number(wallet.totalWithdrawn) : 0,
      pending_withdraw: wallet ? Number(wallet.pendingWithdraw) : 0,
    };
  }

  async getTransactions(
    vendorId: number,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where = { vendorId };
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

  async getWithdrawMethods(): Promise<unknown[]> {
    const rows = await this.prisma.withdrawMethod.findMany({
      where: { status: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((m) => ({
      id: m.id,
      method_name: m.methodName,
      method_fields: m.methodFields ?? [],
      is_default: m.isDefault,
    }));
  }

  async addPayoutAccount(
    vendorId: number,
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
        ownerType: 'vendor',
        vendorId,
        withdrawMethodId: methodId,
        details: details as Prisma.InputJsonValue,
      },
    });
    return { message: 'Payout account added', id: account.id };
  }

  async getPayoutAccounts(vendorId: number): Promise<unknown[]> {
    const rows = await this.prisma.payoutAccount.findMany({
      where: { vendorId },
      include: { withdrawMethod: true },
      orderBy: { id: 'desc' },
    });
    return rows.map((a) => ({
      id: a.id,
      method_name: a.withdrawMethod.methodName,
      details: a.details,
      is_default: a.isDefault,
    }));
  }

  async requestWithdraw(
    vendorId: number,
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
    const minimum = await this.settings.getNumber('vendor.min_withdraw_amount', 0);
    if (amount < minimum) {
      throw new BadRequestException({
        message: `Minimum withdrawal is ${minimum}`,
        errors: [{ code: 'amount', message: `Minimum is ${minimum}` }],
      });
    }

    const id = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.vendorWallet.findUnique({ where: { vendorId } });
      const balance = wallet ? Number(wallet.balance) : 0;
      if (balance < amount) {
        throw new BadRequestException({
          message: 'Insufficient balance',
          errors: [{ code: 'amount', message: 'Insufficient balance' }],
        });
      }
      await tx.vendorWallet.update({
        where: { vendorId },
        data: {
          balance: { decrement: new Prisma.Decimal(amount) },
          pendingWithdraw: { increment: new Prisma.Decimal(amount) },
        },
      });
      const req = await tx.withdrawRequest.create({
        data: {
          ownerType: 'vendor',
          vendorId,
          payoutAccountId: payoutAccountId ?? null,
          amount: new Prisma.Decimal(amount),
          note,
          status: 'pending',
        },
      });
      await tx.partnerWalletTransaction.create({
        data: {
          ownerType: 'vendor',
          vendorId,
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
    vendorId: number,
    offset: number,
    limit = 20,
  ): Promise<Record<string, unknown>> {
    const where = { vendorId };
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
