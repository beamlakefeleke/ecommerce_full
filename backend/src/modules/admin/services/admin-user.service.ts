import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin management of the three end-user populations: customers, vendors and drivers.
 * Covers listing/search, block/unblock and suspend, plus admin adjustments to a
 * customer's wallet and loyalty points (audited, with a ledger entry).
 */
@Injectable()
export class AdminUserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  // ---- customers ----

  async listCustomers(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.CustomerWhereInput = search
      ? {
          OR: [
            { phone: { contains: search } },
            { email: { contains: search, mode: 'insensitive' } },
            { fName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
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
      data: rows.map((c) => ({
        id: c.id,
        f_name: c.fName,
        l_name: c.lName,
        phone: c.phone,
        email: c.email,
        status: c.status,
        wallet_balance: Number(c.walletBalance),
        loyalty_point: c.loyaltyPoint,
        created_at: c.createdAt,
      })),
    };
  }

  async setCustomerStatus(
    adminId: number,
    customerId: number,
    active: boolean,
  ): Promise<{ message: string }> {
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { status: active },
    });
    await this.audit.record({
      adminId,
      action: active ? 'customer.unblock' : 'customer.block',
      subjectType: 'customer',
      subjectId: customerId,
    });
    return { message: active ? 'Customer unblocked' : 'Customer blocked' };
  }

  async adjustWallet(
    adminId: number,
    customerId: number,
    amount: number,
    reason: string,
  ): Promise<{ message: string }> {
    if (amount === 0) {
      throw new BadRequestException({
        message: 'Amount cannot be zero',
        errors: [{ code: 'amount', message: 'Amount cannot be zero' }],
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id: customerId },
        data: { walletBalance: { increment: new Prisma.Decimal(amount) } },
        select: { walletBalance: true },
      });
      await tx.walletTransaction.create({
        data: {
          customerId,
          transactionId: `adj_${customerId}_${Date.now()}`,
          credit: amount > 0 ? new Prisma.Decimal(amount) : new Prisma.Decimal(0),
          debit: amount < 0 ? new Prisma.Decimal(-amount) : new Prisma.Decimal(0),
          balance: customer.walletBalance,
          transactionType: 'admin_adjustment',
          reference: reason,
        },
      });
    });
    await this.audit.record({
      adminId,
      action: 'customer.wallet_adjust',
      subjectType: 'customer',
      subjectId: customerId,
      after: { amount, reason },
    });
    return { message: 'Wallet adjusted' };
  }

  async adjustLoyalty(
    adminId: number,
    customerId: number,
    points: number,
    reason: string,
  ): Promise<{ message: string }> {
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customerId },
        data: { loyaltyPoint: { increment: points } },
      });
      await tx.loyaltyTransaction.create({
        data: {
          customerId,
          transactionId: `lpadj_${customerId}_${Date.now()}`,
          credit: points > 0 ? new Prisma.Decimal(points) : new Prisma.Decimal(0),
          debit: points < 0 ? new Prisma.Decimal(-points) : new Prisma.Decimal(0),
          balance: new Prisma.Decimal(0),
          transactionType: 'admin_bonus',
          reference: reason,
        },
      });
    });
    await this.audit.record({
      adminId,
      action: 'customer.loyalty_adjust',
      subjectType: 'customer',
      subjectId: customerId,
      after: { points, reason },
    });
    return { message: 'Loyalty points adjusted' };
  }

  // ---- vendors ----

  async listVendors(
    offset: number,
    limit: number,
    status?: string,
    search?: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.VendorWhereInput = {
      ...(status ? { status: status as never } : {}),
      ...(search
        ? {
            OR: [
              { phone: { contains: search } },
              { email: { contains: search, mode: 'insensitive' } },
              { fName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.vendor.count({ where }),
      this.prisma.vendor.findMany({
        where,
        include: { stores: { select: { id: true, name: true } } },
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((v) => ({
        id: v.id,
        f_name: v.fName,
        l_name: v.lName,
        phone: v.phone,
        email: v.email,
        status: v.status,
        stores: v.stores,
        created_at: v.createdAt,
      })),
    };
  }

  async setVendorStatus(
    adminId: number,
    vendorId: number,
    status: 'approved' | 'suspended',
  ): Promise<{ message: string }> {
    const vendor = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) {
      throw new NotFoundException({
        message: 'Vendor not found',
        errors: [{ code: 'not_found', message: 'Vendor not found' }],
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.vendor.update({ where: { id: vendorId }, data: { status } });
      // Suspending hides the stores from customers; re-approving shows them.
      await tx.store.updateMany({
        where: { vendorId },
        data: { active: status === 'approved' },
      });
    });
    await this.audit.record({
      adminId,
      action: `vendor.${status === 'suspended' ? 'suspend' : 'reinstate'}`,
      subjectType: 'vendor',
      subjectId: vendorId,
    });
    return { message: status === 'suspended' ? 'Vendor suspended' : 'Vendor reinstated' };
  }

  async setStoreCommission(
    adminId: number,
    storeId: number,
    percent: number | null,
  ): Promise<{ message: string }> {
    // Store-scoped commission is a CommissionRule; null removes the override.
    if (percent == null) {
      await this.prisma.commissionRule.deleteMany({
        where: { scope: 'store', storeId },
      });
    } else {
      const existing = await this.prisma.commissionRule.findFirst({
        where: { scope: 'store', storeId },
      });
      if (existing) {
        await this.prisma.commissionRule.update({
          where: { id: existing.id },
          data: { orderCommissionPercent: new Prisma.Decimal(percent) },
        });
      } else {
        await this.prisma.commissionRule.create({
          data: {
            scope: 'store',
            storeId,
            orderCommissionPercent: new Prisma.Decimal(percent),
          },
        });
      }
    }
    await this.audit.record({
      adminId,
      action: 'store.commission',
      subjectType: 'store',
      subjectId: storeId,
      after: { percent },
    });
    return { message: 'Store commission updated' };
  }

  // ---- drivers ----

  async listDrivers(
    offset: number,
    limit: number,
    status?: string,
    search?: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.DeliveryManWhereInput = {
      ...(status ? { status: status as never } : {}),
      ...(search
        ? {
            OR: [
              { phone: { contains: search } },
              { fName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.deliveryMan.count({ where }),
      this.prisma.deliveryMan.findMany({
        where,
        include: { wallet: true },
        orderBy: { id: 'desc' },
        skip: (offset - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      total_size: total,
      limit: String(limit),
      offset,
      data: rows.map((d) => ({
        id: d.id,
        f_name: d.fName,
        l_name: d.lName,
        phone: d.phone,
        status: d.status,
        is_online: d.isOnline,
        zone_id: d.zoneId,
        avg_rating: d.avgRating,
        cash_in_hand: d.wallet ? Number(d.wallet.collectedCash) : 0,
        created_at: d.createdAt,
      })),
    };
  }

  async setDriverStatus(
    adminId: number,
    driverId: number,
    status: 'approved' | 'suspended',
  ): Promise<{ message: string }> {
    await this.prisma.deliveryMan.update({
      where: { id: driverId },
      data: { status, ...(status === 'suspended' ? { isOnline: false } : {}) },
    });
    await this.audit.record({
      adminId,
      action: `driver.${status === 'suspended' ? 'suspend' : 'reinstate'}`,
      subjectType: 'delivery_man',
      subjectId: driverId,
    });
    return { message: status === 'suspended' ? 'Driver suspended' : 'Driver reinstated' };
  }
}
