import { api, type Query } from "@/lib/api/client";

/** Store / driver embeds as serialized by the backend. */
export type OrderStoreEmbed = {
  id: number;
  name?: string | null;
  logo_full_url?: string | null;
  phone?: string | null;
  address?: string | null;
} | null;

export type OrderDriverEmbed = {
  id: number;
  f_name?: string | null;
  l_name?: string | null;
  phone?: string | null;
  image?: string | null;
  lat?: string | null;
  lng?: string | null;
} | null;

/** Subset of orderToWire the admin UI reads (money fields are always numeric). */
export type OrderWire = {
  id: number;
  user_id: number | null;
  order_amount: number;
  coupon_discount_amount: number;
  total_tax_amount: number;
  delivery_charge: number;
  store_discount_amount: number;
  dm_tips: number;
  payment_status: string | null;
  order_status: string;
  payment_method: string | null;
  order_type: string | null;
  delivery_status: string | null;
  store_id: number | null;
  module_id: number | null;
  zone_id: number | null;
  delivery_man_id: number | null;
  otp: string | null;
  created_at: string;
  updated_at: string | null;
  schedule_at: string | null;
  scheduled: boolean | null;
  store: OrderStoreEmbed;
  delivery_man: OrderDriverEmbed;
  delivery_address: {
    address: string | null;
    contact_person_name: string | null;
    contact_person_number: string | null;
    latitude: string | null;
    longitude: string | null;
  } | null;
  details_count: number;
};

export type OrderListResponse = {
  total_size: number;
  limit: string;
  offset: number;
  orders: OrderWire[];
};

export type OrderDetailLine = {
  id: number;
  item_id: number | null;
  price: number;
  quantity: number;
  item_snapshot: Record<string, unknown> | null;
};

export type OrderTimelineStep = {
  order_status: string | null;
  delivery_status: string | null;
  by: string | null;
  note: string | null;
  created_at: string;
};

export type OrderDetailResponse = {
  order: OrderWire;
  details: OrderDetailLine[];
  transaction: Record<string, unknown> | null;
  timeline: OrderTimelineStep[];
};

export type LiveOrder = {
  id: number;
  order_status: string;
  delivery_status: string | null;
  store: { id: number; name?: string | null } | null;
  delivery_man: {
    id: number;
    name?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  latitude: string | null;
  longitude: string | null;
  delayed: boolean;
  created_at: string;
};

export type OrderListFilters = {
  status?: string;
  delivery_status?: string;
  store_id?: number;
  zone_id?: number;
  module_id?: number;
  search?: string;
  offset?: number;
};

export const ordersApi = {
  list: (filters: OrderListFilters) =>
    api.get<OrderListResponse>("/admin/orders", filters as Query),
  live: (zoneId?: number) =>
    api.get<LiveOrder[]>("/admin/orders/live", { zone_id: zoneId }),
  details: (id: number) => api.get<OrderDetailResponse>(`/admin/orders/${id}`),
  overrideStatus: (id: number, status: string, note?: string) =>
    api.put<{ message: string }>(`/admin/orders/${id}/status`, { status, note }),
  assignDriver: (id: number, deliveryManId: number) =>
    api.put<{ message: string }>(`/admin/orders/${id}/assign-driver`, {
      delivery_man_id: deliveryManId
    }),
  refund: (id: number, approve: boolean, note?: string) =>
    api.post<{ message: string }>(`/admin/orders/${id}/refund`, { approve, note })
};
