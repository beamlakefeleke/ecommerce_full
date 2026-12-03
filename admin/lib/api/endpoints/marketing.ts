import { api, type Query } from "@/lib/api/client";
import type { PaginatedResponse } from "@/lib/api/endpoints/users";

// ---- types ----

export type BannerRow = {
  id: number;
  title: string | null;
  type: string;
  image: string | null;
  module_id: number | null;
  zone_id: number | null;
  store_id: number | null;
  item_id: number | null;
  is_taxi: boolean;
  featured: boolean;
  status: boolean;
  position: number;
};

export type CouponRow = {
  id: number;
  title: string | null;
  code: string;
  discount: number;
  discount_type: string;
  coupon_type: string;
  min_purchase: number;
  max_discount: number;
  limit: number | null;
  start_date: string | null;
  expire_date: string | null;
  is_taxi: boolean;
  status: boolean;
};

export type CampaignStoreJoin = {
  store_id: number;
  store_name: string | null;
  status: string;
};

export type CampaignRow = {
  id: number;
  title: string;
  image: string | null;
  module_id: number | null;
  available_date_starts: string;
  available_date_ends: string;
  status: boolean;
  stores: CampaignStoreJoin[];
};

export type FlashSaleRow = {
  id: number;
  item_id: number;
  item_name: string | null;
  title: string | null;
  price: number | null;
  discount: number;
  discount_type: string;
  start_date: string;
  end_date: string;
  approval_status: string;
  status: boolean;
};

export type WalletBonusRow = {
  id: number;
  title: string | null;
  bonus_type: string;
  bonus_amount: number;
  minimum_add_amount: number;
  maximum_bonus_amount: number;
  start_date: string | null;
  end_date: string | null;
  status: number;
};

export type AdPlacementRow = {
  id: number;
  code: string;
  name: string;
  kind: "banner" | "product_boost";
  price_per_day: number;
  max_active_slots: number;
  min_days: number;
  max_days: number;
  active_ads: number;
  status: boolean;
};

// ---- api ----

export const marketingApi = {
  banners: () => api.get<BannerRow[]>("/admin/banners"),
  upsertBanner: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/banners", body),
  deleteBanner: (id: number) => api.delete<{ message: string }>(`/admin/banners/${id}`),

  coupons: () => api.get<CouponRow[]>("/admin/coupons"),
  upsertCoupon: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/coupons", body),
  deleteCoupon: (id: number) => api.delete<{ message: string }>(`/admin/coupons/${id}`),

  campaigns: () => api.get<CampaignRow[]>("/admin/campaigns"),
  createCampaign: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/campaigns", body),
  decideCampaignStore: (campaignId: number, storeId: number, approve: boolean) =>
    api.put<{ message: string }>(`/admin/campaigns/${campaignId}/stores/${storeId}`, { approve }),

  flashSales: () => api.get<FlashSaleRow[]>("/admin/flash-sales"),
  createFlashSale: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/flash-sales", body),
  deleteFlashSale: (id: number) => api.delete<{ message: string }>(`/admin/flash-sales/${id}`),

  walletBonuses: () => api.get<WalletBonusRow[]>("/admin/wallet-bonuses"),
  upsertWalletBonus: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/wallet-bonuses", body),

  adPlacements: () => api.get<AdPlacementRow[]>("/admin/ad-placements"),
  upsertAdPlacement: (body: Record<string, unknown>) =>
    api.post<{ message: string; id: number }>("/admin/ad-placements", body),

  sendPush: (body: { title: string; description: string; image?: string; zone_id?: number; module_id?: number }) =>
    api.post<{ message: string; targeted: number }>("/admin/notifications/send", body)
};

// ---- support (moved here from the moderation area of the plan; F12) ----

export type TicketRow = {
  id: number;
  ticket_number: string | null;
  opener_type: string;
  type: string;
  subject: string;
  priority: string;
  status: string;
  order_id: number | null;
  created_at: string;
};

export type TicketMessage = {
  id: number;
  sender_type: string;
  message: string;
  attachments: unknown;
  is_internal: boolean;
  created_at: string;
};

export type TicketDetail = {
  id: number;
  ticket_number: string | null;
  subject: string;
  type: string;
  status: string;
  priority: string;
  messages: TicketMessage[];
};

export const supportApi = {
  tickets: (params: { status?: string; offset?: number }) =>
    api.get<PaginatedResponse<TicketRow>>("/admin/tickets", params as Query),
  ticketDetail: (id: number) => api.get<TicketDetail>(`/admin/tickets/${id}`),
  replyTicket: (id: number, message: string, isInternal = false) =>
    api.post<{ message: string }>(`/admin/tickets/${id}/reply`, { message, is_internal: isInternal }),
  setTicketStatus: (id: number, status: string) =>
    api.put<{ message: string }>(`/admin/tickets/${id}/status`, { status })
};
