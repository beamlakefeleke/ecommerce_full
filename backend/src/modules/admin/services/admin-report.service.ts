import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Admin dashboard and reports. The dashboard gives the headline KPIs (orders, revenue,
 * commission, actors, pending approvals, delayed orders). Reports break revenue and
 * commission down by zone / module / store over a date range, plus top stores and
 * drivers. Admins with a zone scope see only their zone.
 */
@Injectable()
export class AdminReportService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(zoneId: number | null): Promise<Record<string, unknown>> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const zoneWhere = zoneId ? { zoneId } : {};

    const [
      todayOrders,
      monthOrders,
      totalOrders,
      runningOrders,
      pendingApprovals,
      delayedOrders,
      customers,
      vendors,
      pendingVendors,
      drivers,
      pendingDrivers,
      onlineDrivers,
      todayRevenue,
      monthRevenue,
      monthCommission,
      pendingWithdrawals,
    ] = await Promise.all([
      this.prisma.order.count({ where: { ...zoneWhere, createdAt: { gte: startOfDay } } }),
      this.prisma.order.count({ where: { ...zoneWhere, createdAt: { gte: startOfMonth } } }),
      this.prisma.order.count({ where: zoneWhere }),
      this.prisma.order.count({
        where: {
          ...zoneWhere,
          orderStatus: { in: ['pending', 'confirmed', 'processing', 'handover', 'picked_up'] },
        },
      }),
      this.prisma.approvalRequest.count({ where: { status: 'pending' } }),
      this.prisma.order.count({ where: { ...zoneWhere, delayFlaggedAt: { not: null } } }),
      this.prisma.customer.count(),
      this.prisma.vendor.count({ where: { status: 'approved', deletedAt: null } }),
      this.prisma.vendor.count({ where: { status: 'pending' } }),
      this.prisma.deliveryMan.count({ where: { status: 'approved', deletedAt: null } }),
      this.prisma.deliveryMan.count({ where: { status: 'pending' } }),
      this.prisma.deliveryMan.count({ where: { status: 'approved', isOnline: true } }),
      this.revenue({ ...zoneWhere, createdAt: { gte: startOfDay } }),
      this.revenue({ ...zoneWhere, createdAt: { gte: startOfMonth } }),
      this.commission({ ...zoneWhere, createdAt: { gte: startOfMonth } }),
      this.prisma.withdrawRequest.count({ where: { status: 'pending' } }),
    ]);

    return {
      orders: {
        today: todayOrders,
        this_month: monthOrders,
        total: totalOrders,
        running: runningOrders,
        delayed: delayedOrders,
      },
      revenue: {
        today: todayRevenue,
        this_month: monthRevenue,
        this_month_commission: monthCommission,
      },
      actors: {
        customers,
        vendors,
        delivery_men: drivers,
        online_drivers: onlineDrivers,
      },
      pending: {
        approvals: pendingApprovals,
        vendors: pendingVendors,
        delivery_men: pendingDrivers,
        withdrawals: pendingWithdrawals,
      },
    };
  }

  /** Sales + commission over a date range, grouped by day. */
  async salesReport(
    from: Date,
    to: Date,
    zoneId: number | null,
  ): Promise<Record<string, unknown>> {
    const rows = await this.prisma.$queryRawUnsafe<
      {
        day: string;
        orders: bigint;
        gross: string;
        commission: string;
      }[]
    >(
      `SELECT to_char(ot.created_at, 'YYYY-MM-DD') AS day,
              COUNT(*)::bigint AS orders,
              COALESCE(SUM(ot.order_amount), 0)::text AS gross,
              COALESCE(SUM(ot.admin_commission + ot.delivery_commission), 0)::text AS commission
       FROM order_transactions ot
       WHERE ot.created_at BETWEEN $1 AND $2
         ${zoneId ? 'AND ot.zone_id = ' + Number(zoneId) : ''}
       GROUP BY day
       ORDER BY day ASC`,
      from,
      to,
    );
    const totals = rows.reduce(
      (acc, r) => {
        acc.orders += Number(r.orders);
        acc.gross += Number(r.gross);
        acc.commission += Number(r.commission);
        return acc;
      },
      { orders: 0, gross: 0, commission: 0 },
    );
    return {
      from,
      to,
      totals,
      series: rows.map((r) => ({
        day: r.day,
        orders: Number(r.orders),
        gross: Number(r.gross),
        commission: Number(r.commission),
      })),
    };
  }

  async byModule(from: Date, to: Date): Promise<unknown[]> {
    const grouped = await this.prisma.orderTransaction.groupBy({
      by: ['moduleId'],
      where: { createdAt: { gte: from, lte: to } },
      _count: { _all: true },
      _sum: { orderAmount: true, adminCommission: true },
    });
    const moduleIds = grouped.map((g) => g.moduleId).filter((v): v is number => v != null);
    const modules = moduleIds.length
      ? await this.prisma.module.findMany({ where: { id: { in: moduleIds } } })
      : [];
    const nameMap = new Map(modules.map((m) => [m.id, m.moduleName]));
    return grouped.map((g) => ({
      module_id: g.moduleId,
      module_name: g.moduleId ? nameMap.get(g.moduleId) : null,
      orders: g._count._all,
      gross: Number(g._sum.orderAmount ?? 0),
      commission: Number(g._sum.adminCommission ?? 0),
    }));
  }

  async topStores(from: Date, to: Date, limit = 10): Promise<unknown[]> {
    const grouped = await this.prisma.orderTransaction.groupBy({
      by: ['storeId'],
      where: { createdAt: { gte: from, lte: to }, storeId: { not: null } },
      _count: { _all: true },
      _sum: { orderAmount: true },
      orderBy: { _sum: { orderAmount: 'desc' } },
      take: limit,
    });
    const ids = grouped.map((g) => g.storeId).filter((v): v is number => v != null);
    const stores = ids.length
      ? await this.prisma.store.findMany({ where: { id: { in: ids } } })
      : [];
    const nameMap = new Map(stores.map((s) => [s.id, s.name]));
    return grouped.map((g) => ({
      store_id: g.storeId,
      store_name: g.storeId ? nameMap.get(g.storeId) : null,
      orders: g._count._all,
      gross: Number(g._sum.orderAmount ?? 0),
    }));
  }

  async topDrivers(from: Date, to: Date, limit = 10): Promise<unknown[]> {
    const grouped = await this.prisma.orderTransaction.groupBy({
      by: ['deliveryManId'],
      where: { createdAt: { gte: from, lte: to }, deliveryManId: { not: null } },
      _count: { _all: true },
      _sum: { deliveryManAmount: true },
      orderBy: { _count: { deliveryManId: 'desc' } },
      take: limit,
    });
    const ids = grouped.map((g) => g.deliveryManId).filter((v): v is number => v != null);
    const drivers = ids.length
      ? await this.prisma.deliveryMan.findMany({ where: { id: { in: ids } } })
      : [];
    const nameMap = new Map(drivers.map((d) => [d.id, `${d.fName} ${d.lName ?? ''}`.trim()]));
    return grouped.map((g) => ({
      delivery_man_id: g.deliveryManId,
      name: g.deliveryManId ? nameMap.get(g.deliveryManId) : null,
      deliveries: g._count._all,
      earned: Number(g._sum.deliveryManAmount ?? 0),
    }));
  }

  // ---- helpers ----

  private async revenue(where: Prisma.OrderTransactionWhereInput): Promise<number> {
    const agg = await this.prisma.orderTransaction.aggregate({
      where,
      _sum: { orderAmount: true },
    });
    return Number(agg._sum.orderAmount ?? 0);
  }

  private async commission(
    where: Prisma.OrderTransactionWhereInput,
  ): Promise<number> {
    const agg = await this.prisma.orderTransaction.aggregate({
      where,
      _sum: { adminCommission: true, deliveryCommission: true },
    });
    return (
      Number(agg._sum.adminCommission ?? 0) +
      Number(agg._sum.deliveryCommission ?? 0)
    );
  }
}
