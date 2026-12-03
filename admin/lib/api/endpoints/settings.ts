import { api, type Query } from "@/lib/api/client";

export type BusinessSetting = {
  key: string;
  group: string | null;
  value: unknown;
  is_public: boolean;
  description: string | null;
};

export type HtmlPage = {
  id: number;
  key: string;
  locale: string;
  content: string;
};

export type OrderReason = {
  id: number;
  reason: string;
  kind: string;
  user_type: string | null;
  status: boolean;
};

export type AppVersion = {
  id: number;
  app: string;
  platform: string;
  minimum_version: string | null;
  latest_version: string | null;
  force_update: boolean;
  download_url: string | null;
};

export const settingsApi = {
  businessSettings: (group?: string) =>
    api.get<BusinessSetting[]>("/admin/settings/business", { group } as Query),
  setBusinessSetting: (key: string, value: unknown, group?: string) =>
    api.put<{ message: string }>("/admin/settings/business", { key, value, group }),

  appConfig: () => api.get<Record<string, unknown>>("/admin/settings/app-config"),
  updateAppConfig: (data: Record<string, unknown>) =>
    api.put<{ message: string }>("/admin/settings/app-config", data),

  pages: () => api.get<HtmlPage[]>("/admin/settings/pages"),
  upsertPage: (key: string, locale: string, content: string) =>
    api.put<{ message: string }>("/admin/settings/pages", { key, locale, content }),

  orderReasons: () => api.get<OrderReason[]>("/admin/settings/order-reasons"),
  createOrderReason: (reason: string, kind: string) =>
    api.post<{ message: string; id: number }>("/admin/settings/order-reasons", { reason, kind }),
  deleteOrderReason: (id: number) =>
    api.delete<{ message: string }>(`/admin/settings/order-reasons/${id}`),

  appVersions: () => api.get<AppVersion[]>("/admin/settings/app-versions"),
  updateAppVersion: (id: number, body: { minimum_version?: string; latest_version?: string; force_update?: boolean; download_url?: string }) =>
    api.put<{ message: string }>(`/admin/settings/app-versions/${id}`, body),

  setup2fa: () => api.post<{ secret: string; uri: string }>("/admin/2fa/setup"),
  enable2fa: (otp: string) => api.post<{ message: string }>("/admin/2fa/enable", { otp }),
  disable2fa: (password: string) => api.post<{ message: string }>("/admin/2fa/disable", { password }),
  changePassword: (current_password: string, new_password: string) =>
    api.put<{ message: string }>("/admin/change-password", { current_password, new_password })
};
