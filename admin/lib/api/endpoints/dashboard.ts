import { api } from "@/lib/api/client";

/** Shape of GET /admin/dashboard (see backend AdminReportService.dashboard). */
export type DashboardSummary = {
  orders: {
    today: number;
    this_month: number;
    total: number;
    running: number;
    delayed: number;
  };
  revenue: {
    today: number;
    this_month: number;
    this_month_commission: number;
  };
  actors: {
    customers: number;
    vendors: number;
    delivery_men: number;
    online_drivers: number;
  };
  pending: {
    approvals: number;
    vendors: number;
    delivery_men: number;
    withdrawals: number;
  };
};

export const dashboardApi = {
  summary: () => api.get<DashboardSummary>("/admin/dashboard")
};
