import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoyaltyTransaction, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../core/prisma/prisma.service';

const PAGE = 10;

/**
 * Loyalty business logic. Reproduces the Flutter loyalty data source:
 *   GET  /customer/loyalty-point/transactions?offset= -> { total_size, data: [...] }
 *   POST /customer/loyalty-point/point-transfer { point } -> 200
 *
 * Point-to-wallet converts loyalty points to wallet balance at LOYALTY_POINT_VALUE, in a
 * transaction that debits points, credits the wallet, and writes a ledger entry.
 */
@Injectable()
export class LoyaltyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private toWire(t: LoyaltyTransaction): Record<string, unknown> {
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
  ): Promise<{ total_size: number; data: unknown[] }> {
    const where = { customerId };
    const [total, rows] = await Promise.all([
      this.prisma.loyaltyTransaction.count({ where }),
      this.prisma.loyaltyTransaction.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return { total_size: total, data: rows.map((t) => this.toWire(t)) };
  }

  async pointToWallet(
    customerId: number,
    point: number,
  ): Promise<{ message: string }> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer || customer.loyaltyPoint < point) {
      throw new BadRequestException({
        message: 'Insufficient loyalty points',
        errors: [{ code: 'loyalty', message: 'Insufficient loyalty points' }],
      });
    }

    const pointValue = this.config.get<number>('loyalty.pointValue') ?? 1;
    const credit = point * pointValue;

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id: customerId },
        data: {
          loyaltyPoint: { decrement: point },
          walletBalance: { increment: new Prisma.Decimal(credit) },
        },
      });
      await tx.loyaltyTransaction.create({
        data: {
          customerId,
          transactionId: randomUUID(),
          debit: new Prisma.Decimal(point),
          balance: new Prisma.Decimal(updated.loyaltyPoint),
          transactionType: 'point_to_wallet',
          reference: 'point_to_wallet',
        },
      });
    });

    return { message: 'Points converted to wallet successfully' };
  }
}
