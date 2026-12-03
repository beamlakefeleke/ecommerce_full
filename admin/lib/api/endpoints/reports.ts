import { api, type Query } from "@/lib/api/client";

export type SalesReport = {
  from: string;
  to: string;
  totals: { orders: number; gross: number; commission: number };
  series: { day: string; orders: number; gross: number; commission: number }[];
};

export type ModuleReportRow = {
  module_id: number | null;
  module_name: string | null;
  orders: number;
  gross: number;
  commission: number;
};

export type TopStoreRow = {
  store_id: number | null;
  store_name: string | null;
  orders: number;
  gross: number;
};

export type TopDriverRow = {
  delivery_man_id: number | null;
  name: string | null;
  deliveries: number;
  earned: number;
};

export type ReportRange = { from?: string; to?: string };

export const reportsApi = {
  sales: (range: ReportRange) => api.get<SalesReport>("/admin/reports/sales", range as Query),
  byModule: (range: ReportRange) =>
    api.get<ModuleReportRow[]>("/admin/reports/by-module", range as Query),
  topStores: (range: ReportRange, limit = 10) =>
    api.get<TopStoreRow[]>("/admin/reports/top-stores", { ...range, limit } as Query),
  topDrivers: (range: ReportRange, limit = 10) =>
    api.get<TopDriverRow[]>("/admin/reports/top-drivers", { ...range, limit } as Query)
};
