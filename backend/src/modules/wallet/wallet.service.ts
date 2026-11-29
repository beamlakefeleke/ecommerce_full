import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoyaltyTransaction, WalletBonus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AddFundDto } from './dto/add-fund.dto';

const PAGE = 10;

/**
 * Wallet business logic. Reproduces the Flutter wallet data source:
 *   GET  /customer/wallet/transactions -> TransactionModel ({ total_size, limit, offset, data })
 *   GET  /customer/wallet/bonuses       -> FundBonusModel[]
 *   POST /customer/wallet/add-fund       -> { redirect_link }
 *
 * Wallet transactions reuse the shared LoyaltyTransaction ledger (the client shares one
 * TransactionModel across loyalty + wallet). add-fund returns a payment-gateway redirect
 * link; a real provider can back the /wallet/pay route later without changing the contract.
 */
@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private txToWire(t: LoyaltyTransaction): Record<string, unknown> {
    return {
      user_id: t.customerId,
      transaction_id: t.transactionId,
      credit: Number(t.credit),
      debit: Number(t.debit),
      admin_bonus: Number(t.adminBonus),
      balance: Number(t.balance),
      transaction_type: t.transactionType,
      reference: t.reference,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    };
  }

  async getTransactions(
    customerId: number,
    offset: number,
    type: string,
  ): Promise<Record<string, unknown>> {
    const where = {
      customerId,
      ...(type === 'credit' ? { credit: { gt: 0 } } : {}),
      ...(type === 'debit' ? { debit: { gt: 0 } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.loyaltyTransaction.count({ where }),
      this.prisma.loyaltyTransaction.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return {
      total_size: total,
      limit: String(PAGE),
      offset: String(offset),
      data: rows.map((t) => this.txToWire(t)),
    };
  }

  private bonusToWire(b: WalletBonus): Record<string, unknown> {
    return {
      id: b.id,
      title: b.title,
      description: b.description,
      bonus_type: b.bonusType,
      bonus_amount: Number(b.bonusAmount),
      minimum_add_amount: Number(b.minimumAddAmount),
      maximum_bonus_amount: Number(b.maximumBonusAmount),
      start_date: b.startDate,
      end_date: b.endDate,
      status: b.status,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
    };
  }

  async getBonuses(): Promise<unknown[]> {
    const rows = await this.prisma.walletBonus.findMany({
      where: { status: 1 },
      orderBy: { id: 'asc' },
    });
    return rows.map((b) => this.bonusToWire(b));
  }

  async addFund(
    customerId: number,
    dto: AddFundDto,
  ): Promise<{ redirect_link: string }> {
    // Create a pending payment session the gateway route will complete. The client opens
    // redirect_link and returns to `callback` after the provider confirms payment.
    const sessionId = randomUUID();
    // In production this points at a hosted payment page for `payment_method`.
    const redirect = `${dto.callback ?? ''}${dto.callback?.includes('?') ? '&' : '?'}session=${sessionId}&amount=${dto.amount}&method=${encodeURIComponent(
      dto.payment_method,
    )}&customer_id=${customerId}`;
    return { redirect_link: redirect };
  }
}
