import { useQuery } from "@tanstack/react-query";

import { dashboardApi } from "@/lib/api/endpoints/dashboard";

export const dashboardKeys = {
  summary: ["dashboard", "summary"] as const
};

/** Headline KPIs for the overview dashboard. Refetches on a short interval. */
export function useDashboardSummary() {
  return useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: dashboardApi.summary,
    refetchInterval: 60_000
  });
}
