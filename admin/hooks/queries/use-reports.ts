import { useQuery } from "@tanstack/react-query";

import { reportsApi, type ReportRange } from "@/lib/api/endpoints/reports";

export const reportKeys = {
  sales: (range: ReportRange) => ["reports", "sales", range] as const,
  byModule: (range: ReportRange) => ["reports", "by-module", range] as const,
  topStores: (range: ReportRange) => ["reports", "top-stores", range] as const,
  topDrivers: (range: ReportRange) => ["reports", "top-drivers", range] as const
};

export function useSalesReport(range: ReportRange) {
  return useQuery({ queryKey: reportKeys.sales(range), queryFn: () => reportsApi.sales(range) });
}

export function useModuleReport(range: ReportRange) {
  return useQuery({
    queryKey: reportKeys.byModule(range),
    queryFn: () => reportsApi.byModule(range)
  });
}

export function useTopStores(range: ReportRange) {
  return useQuery({
    queryKey: reportKeys.topStores(range),
    queryFn: () => reportsApi.topStores(range)
  });
}

export function useTopDrivers(range: ReportRange) {
  return useQuery({
    queryKey: reportKeys.topDrivers(range),
    queryFn: () => reportsApi.topDrivers(range)
  });
}
