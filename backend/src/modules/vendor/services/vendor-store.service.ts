import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { storeToWire } from '../../store/store.serializer';

/**
 * Vendor store + profile + dashboard. The vendor edits their own store and sees today's
 * numbers. Sensitive changes (name, location, legal docs) that need re-approval are
 * handled by the admin approval module; routine fields update directly here.
 */
@Injectable()
export class VendorStoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(vendorId: number): Promise<Record<string, unknown>> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) {
      throw new NotFoundException({
        message: 'Vendor not found',
        errors: [{ code: 'not_found', message: 'Vendor not found' }],
      });
    }
    return {
      id: vendor.id,
      f_name: vendor.fName,
      l_name: vendor.lName,
      phone: vendor.phone,
      email: vendor.email,
      image: vendor.image,
      status: vendor.status,
    };
  }

  async getStore(storeId: number): Promise<Record<string, unknown>> {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { discounts: { take: 1 }, schedules: true },
    });
    if (!store) {
      throw new NotFoundException({
        message: 'Store not found',
        errors: [{ code: 'not_found', message: 'Store not found' }],
      });
    }
    return storeToWire(store);
  }

  async updateBusinessSetup(
    storeId: number,
    body: {
      minimum_order?: number;
      delivery_time?: string;
      free_delivery?: boolean;
      take_away?: boolean;
      delivery?: boolean;
      schedule_order?: boolean;
      tax?: number;
      gst?: string;
    },
  ): Promise<{ message: string }> {
    await this.prisma.store.update({
      where: { id: storeId },
      data: {
        minimumOrder: body.minimum_order,
        deliveryTime: body.delivery_time,
        freeDelivery: body.free_delivery,
        takeAway: body.take_away,
        delivery: body.delivery,
        scheduleOrder: body.schedule_order,
        tax: body.tax,
      },
    });
    return { message: 'Business settings updated' };
  }

  async toggleOpen(
    storeId: number,
    open: boolean,
  ): Promise<{ message: string }> {
    await this.prisma.store.update({
      where: { id: storeId },
      data: { open: open ? 1 : 0 },
    });
    return { message: open ? 'Store opened' : 'Store closed' };
  }

  async getSchedules(storeId: number): Promise<unknown[]> {
    const rows = await this.prisma.storeSchedule.findMany({
      where: { storeId },
      orderBy: [{ day: 'asc' }, { openingTime: 'asc' }],
    });
    return rows.map((s) => ({
      id: s.id,
      day: s.day,
      opening_time: s.openingTime,
      closing_time: s.closingTime,
    }));
  }

  async addSchedule(
    storeId: number,
    day: number,
    openingTime: string,
    closingTime: string,
  ): Promise<{ message: string }> {
    await this.prisma.storeSchedule.create({
      data: { storeId, day, openingTime, closingTime },
    });
    return { message: 'Schedule added' };
  }

  async removeSchedule(
    storeId: number,
    scheduleId: number,
  ): Promise<{ message: string }> {
    await this.prisma.storeSchedule.deleteMany({
      where: { id: scheduleId, storeId },
    });
    return { message: 'Schedule removed' };
  }

  /** Today/week/month order counts and earnings for the dashboard. */
  async dashboard(
    vendorId: number,
    storeId: number,
  ): Promise<Record<string, unknown>> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfDay.getDate() - startOfDay.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [todayOrders, weekOrders, monthOrders, pending, wallet, itemCount] =
      await Promise.all([
        this.prisma.order.count({
          where: { storeId, createdAt: { gte: startOfDay } },
        }),
        this.prisma.order.count({
          where: { storeId, createdAt: { gte: startOfWeek } },
        }),
        this.prisma.order.count({
          where: { storeId, createdAt: { gte: startOfMonth } },
        }),
        this.prisma.order.count({
          where: { storeId, orderStatus: 'pending' },
        }),
        this.prisma.vendorWallet.findUnique({ where: { vendorId } }),
        this.prisma.item.count({ where: { storeId, deletedAt: null } }),
      ]);

    const monthEarning = await this.prisma.orderTransaction.aggregate({
      where: { storeId, createdAt: { gte: startOfMonth } },
      _sum: { storeAmount: true },
    });

    return {
      today_order_count: todayOrders,
      this_week_order_count: weekOrders,
      this_month_order_count: monthOrders,
      pending_order_count: pending,
      item_count: itemCount,
      wallet_balance: wallet ? Number(wallet.balance) : 0,
      total_earning: wallet ? Number(wallet.totalEarning) : 0,
      this_month_earning: Number(monthEarning._sum.storeAmount ?? 0),
    };
  }

  async updateFcmToken(
    vendorId: number,
    token: string | null,
  ): Promise<Record<string, unknown>> {
    await this.prisma.vendor.update({
      where: { id: vendorId },
      data: { cmFirebaseToken: token === '@' ? null : token },
    });
    return {};
  }
}
