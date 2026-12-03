"use client";

import Link from "next/link";
import {
  ShoppingCartIcon,
  BanknoteIcon,
  CalendarDaysIcon,
  UsersIcon,
  StoreIcon,
  BikeIcon,
  PercentIcon,
  ClipboardCheckIcon,
  WalletIcon,
  AlertTriangleIcon,
  ActivityIcon
} from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBirr, formatNumber } from "@/lib/format";
import { useDashboardSummary } from "@/hooks/queries/use-dashboard";

export function DashboardOverview() {
  const { data, isLoading, isError } = useDashboardSummary();

  const pending = data?.pending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Marketplace activity at a glance"
      />

      {isError && (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            Could not load dashboard data. Check that the backend is running and try again.
          </CardContent>
        </Card>
      )}

      {/* Headline KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Orders today"
          value={formatNumber(data?.orders.today)}
          hint={`${formatNumber(data?.orders.running)} running now`}
          icon={ShoppingCartIcon}
          loading={isLoading}
        />
        <StatCard
          label="Revenue this month"
          value={formatBirr(data?.revenue.this_month)}
          hint={`${formatBirr(data?.revenue.today)} today`}
          icon={BanknoteIcon}
          loading={isLoading}
        />
        <StatCard
          label="Commission this month"
          value={formatBirr(data?.revenue.this_month_commission)}
          icon={PercentIcon}
          loading={isLoading}
        />
        <StatCard
          label="Orders this month"
          value={formatNumber(data?.orders.this_month)}
          hint={`${formatNumber(data?.orders.total)} all time`}
          icon={CalendarDaysIcon}
          loading={isLoading}
        />
      </div>

      {/* Actor counts */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customers"
          value={formatNumber(data?.actors.customers)}
          icon={UsersIcon}
          loading={isLoading}
        />
        <StatCard
          label="Active vendors"
          value={formatNumber(data?.actors.vendors)}
          icon={StoreIcon}
          loading={isLoading}
        />
        <StatCard
          label="Active drivers"
          value={formatNumber(data?.actors.delivery_men)}
          hint={`${formatNumber(data?.actors.online_drivers)} online`}
          icon={BikeIcon}
          loading={isLoading}
        />
        <StatCard
          label="Delayed orders"
          value={formatNumber(data?.orders.delayed)}
          icon={AlertTriangleIcon}
          loading={isLoading}
        />
      </div>

      {/* Attention queue */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <ActivityIcon className="size-4" /> Needs attention
          </CardTitle>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/approvals">Open approvals</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <AttentionItem
                href="/dashboard/approvals"
                icon={<ClipboardCheckIcon className="size-4" />}
                label="Pending approvals"
                count={pending?.approvals ?? 0}
              />
              <AttentionItem
                href="/dashboard/vendors"
                icon={<StoreIcon className="size-4" />}
                label="Vendors to review"
                count={pending?.vendors ?? 0}
              />
              <AttentionItem
                href="/dashboard/drivers"
                icon={<BikeIcon className="size-4" />}
                label="Drivers to review"
                count={pending?.delivery_men ?? 0}
              />
              <AttentionItem
                href="/dashboard/finance/withdrawals"
                icon={<WalletIcon className="size-4" />}
                label="Withdrawals pending"
                count={pending?.withdrawals ?? 0}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AttentionItem({
  href,
  icon,
  label,
  count
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <Link
      href={href}
      className="hover:bg-accent flex items-center justify-between rounded-lg border p-3 transition-colors">
      <span className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{icon}</span>
        {label}
      </span>
      <Badge variant={count > 0 ? "default" : "secondary"}>{count}</Badge>
    </Link>
  );
}
