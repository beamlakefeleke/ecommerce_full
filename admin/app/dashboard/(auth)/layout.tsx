import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/sidebar/app-sidebar";
import { SiteHeader } from "@/components/layout/header";
import { getCurrentUser } from "@/lib/auth/current-user";
import { LOGIN_PATH } from "@/lib/config";
import { QueryProvider } from "@/providers/query-provider";
import { SessionProvider } from "@/providers/session-provider";

export default async function AuthLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Resolve the session server-side. The middleware already blocks missing cookies; this
  // also catches an expired/invalid token so the shell never renders for a stale session.
  const user = await getCurrentUser();
  if (!user) {
    redirect(LOGIN_PATH);
  }

  const cookieStore = await cookies();
  const defaultOpen =
    cookieStore.get("sidebar_state")?.value === "true" ||
    cookieStore.get("sidebar_state") === undefined;

  return (
    <QueryProvider>
      <SessionProvider user={user}>
        <SidebarProvider
          defaultOpen={defaultOpen}
          style={
            {
              "--sidebar-width": "calc(var(--spacing) * 64)",
              "--header-height": "calc(var(--spacing) * 14)"
            } as React.CSSProperties
          }>
          <AppSidebar variant="inset" />
          <SidebarInset>
            <SiteHeader />
            <div className="flex flex-1 flex-col">
              <div className="@container/main p-4 xl:group-data-[theme-content-layout=centered]/layout:container xl:group-data-[theme-content-layout=centered]/layout:mx-auto">
                {children}
              </div>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </SessionProvider>
    </QueryProvider>
  );
}
