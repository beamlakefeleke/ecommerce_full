import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { settingsApi } from "@/lib/api/endpoints/settings";
import { ApiError } from "@/lib/api/errors";

export const settingKeys = {
  business: (group?: string) => ["settings", "business", group ?? "all"] as const,
  businessPrefix: ["settings", "business"] as const,
  appConfig: ["settings", "app-config"] as const,
  pages: ["settings", "pages"] as const,
  orderReasons: ["settings", "order-reasons"] as const,
  appVersions: ["settings", "app-versions"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export const useBusinessSettings = (group?: string) =>
  useQuery({ queryKey: settingKeys.business(group), queryFn: () => settingsApi.businessSettings(group) });

export const useAppConfig = () =>
  useQuery({ queryKey: settingKeys.appConfig, queryFn: settingsApi.appConfig });

export const useHtmlPages = () =>
  useQuery({ queryKey: settingKeys.pages, queryFn: settingsApi.pages });

export const useOrderReasons = () =>
  useQuery({ queryKey: settingKeys.orderReasons, queryFn: settingsApi.orderReasons });

export const useAppVersions = () =>
  useQuery({ queryKey: settingKeys.appVersions, queryFn: settingsApi.appVersions });

function useSettingsMutation<TVars>(fn: (vars: TVars) => Promise<{ message: string }>, keys: readonly (readonly unknown[])[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message || "Saved");
      for (const k of keys) void qc.invalidateQueries({ queryKey: k });
    },
    onError
  });
}

export const useSetBusinessSetting = () =>
  useSettingsMutation(
    (v: { key: string; value: unknown; group?: string }) => settingsApi.setBusinessSetting(v.key, v.value, v.group),
    [settingKeys.businessPrefix]
  );

export const useUpdateAppConfig = () =>
  useSettingsMutation((data: Record<string, unknown>) => settingsApi.updateAppConfig(data), [settingKeys.appConfig]);

export const useUpsertPage = () =>
  useSettingsMutation(
    (v: { key: string; locale: string; content: string }) => settingsApi.upsertPage(v.key, v.locale, v.content),
    [settingKeys.pages]
  );

export const useCreateOrderReason = () =>
  useSettingsMutation(
    (v: { reason: string; kind: string }) => settingsApi.createOrderReason(v.reason, v.kind),
    [settingKeys.orderReasons]
  );

export const useDeleteOrderReason = () =>
  useSettingsMutation((id: number) => settingsApi.deleteOrderReason(id), [settingKeys.orderReasons]);

export const useUpdateAppVersion = () =>
  useSettingsMutation(
    (v: { id: number } & Parameters<typeof settingsApi.updateAppVersion>[1]) => {
      const { id, ...body } = v;
      return settingsApi.updateAppVersion(id, body);
    },
    [settingKeys.appVersions]
  );

export function useSetup2fa() {
  return useMutation({ mutationFn: settingsApi.setup2fa, onError });
}

export function useEnable2fa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (otp: string) => settingsApi.enable2fa(otp),
    onSuccess: (res) => {
      toast.success(res.message || "2FA enabled");
      void qc.invalidateQueries({ queryKey: ["session"] });
    },
    onError
  });
}

export function useDisable2fa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => settingsApi.disable2fa(password),
    onSuccess: (res) => {
      toast.success(res.message || "2FA disabled");
      void qc.invalidateQueries({ queryKey: ["session"] });
    },
    onError
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (v: { current_password: string; new_password: string }) =>
      settingsApi.changePassword(v.current_password, v.new_password),
    onSuccess: (res) => toast.success(res.message || "Password changed"),
    onError
  });
}
