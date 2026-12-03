import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { marketingApi, supportApi } from "@/lib/api/endpoints/marketing";
import { ApiError } from "@/lib/api/errors";

export const marketingKeys = {
  banners: ["marketing", "banners"] as const,
  coupons: ["marketing", "coupons"] as const,
  campaigns: ["marketing", "campaigns"] as const,
  flashSales: ["marketing", "flash-sales"] as const,
  walletBonuses: ["marketing", "wallet-bonuses"] as const,
  adPlacements: ["marketing", "ad-placements"] as const
};

export const supportKeys = {
  tickets: (params: { status?: string; offset?: number }) => ["support", "tickets", params] as const,
  ticketsPrefix: ["support", "tickets"] as const,
  detail: (id: number) => ["support", "detail", id] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

function useList<T>(key: readonly unknown[], fn: () => Promise<T>) {
  return useQuery({ queryKey: key, queryFn: fn });
}

export const useBanners = () => useList(marketingKeys.banners, marketingApi.banners);
export const useCoupons = () => useList(marketingKeys.coupons, marketingApi.coupons);
export const useCampaigns = () => useList(marketingKeys.campaigns, marketingApi.campaigns);
export const useFlashSales = () => useList(marketingKeys.flashSales, marketingApi.flashSales);
export const useWalletBonuses = () => useList(marketingKeys.walletBonuses, marketingApi.walletBonuses);
export const useAdPlacements = () => useList(marketingKeys.adPlacements, marketingApi.adPlacements);

function useMarketingMutation<TVars>(
  fn: (vars: TVars) => Promise<{ message: string }>,
  key: readonly unknown[]
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message || "Saved");
      void qc.invalidateQueries({ queryKey: key });
    },
    onError
  });
}

export const useUpsertBanner = () => useMarketingMutation(marketingApi.upsertBanner, marketingKeys.banners);
export const useDeleteBanner = () => useMarketingMutation((id: number) => marketingApi.deleteBanner(id), marketingKeys.banners);
export const useUpsertCoupon = () => useMarketingMutation(marketingApi.upsertCoupon, marketingKeys.coupons);
export const useDeleteCoupon = () => useMarketingMutation((id: number) => marketingApi.deleteCoupon(id), marketingKeys.coupons);
export const useCreateCampaign = () => useMarketingMutation(marketingApi.createCampaign, marketingKeys.campaigns);
export const useDecideCampaignStore = () => useMarketingMutation(
  (v: { campaignId: number; storeId: number; approve: boolean }) =>
    marketingApi.decideCampaignStore(v.campaignId, v.storeId, v.approve),
  marketingKeys.campaigns
);
export const useCreateFlashSale = () => useMarketingMutation(marketingApi.createFlashSale, marketingKeys.flashSales);
export const useDeleteFlashSale = () => useMarketingMutation((id: number) => marketingApi.deleteFlashSale(id), marketingKeys.flashSales);
export const useUpsertWalletBonus = () => useMarketingMutation(marketingApi.upsertWalletBonus, marketingKeys.walletBonuses);
export const useUpsertAdPlacement = () => useMarketingMutation(marketingApi.upsertAdPlacement, marketingKeys.adPlacements);
export const useSendPush = () =>
  useMutation({
    mutationFn: (v: { title: string; description: string; zone_id?: number; module_id?: number }) =>
      marketingApi.sendPush(v),
    onSuccess: (res) => {
      toast.success(`${res.message} — ${res.targeted} customer(s) targeted`);
    },
    onError
  });

// support
export function useTickets(params: { status?: string; offset?: number }) {
  return useQuery({ queryKey: supportKeys.tickets(params), queryFn: () => supportApi.tickets(params) });
}

export function useTicketDetail(id: number) {
  return useQuery({
    queryKey: supportKeys.detail(id),
    queryFn: () => supportApi.ticketDetail(id),
    enabled: id > 0
  });
}

export function useReplyTicket(id: number) {
  const qc = useQueryClient();
  return useMarketingMutation(
    (v: { message: string; isInternal: boolean }) => supportApi.replyTicket(id, v.message, v.isInternal),
    supportKeys.detail(id)
  );
}

export function useSetTicketStatus(id: number) {
  return useMarketingMutation(
    (status: string) => supportApi.setTicketStatus(id, status),
    [supportKeys.ticketsPrefix, supportKeys.detail(id)]
  );
}
