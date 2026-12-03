"use client";

import Link from "next/link";
import { AlertTriangleIcon, RadioIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { OrderStatusBadge, DeliveryStatusBadge } from "@/components/shared/order-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useLiveOrders } from "@/hooks/queries/use-orders";
import type { LiveOrder } from "@/lib/api/endpoints/orders";

/** Step grouping mirrors the backend's active statuses on the live board. */
const STEP_ORDER = ["pending", "confirmed", "processing", "handover", "picked_up"] as const;

const STEP_META: Record<string, { label: string; description: string }> = {
  pending: { label: "Pending", description: "Awaiting store confirmation" },
  confirmed: { label: "Confirmed", description: "Store accepted the order" },
  processing: { label: "Processing", description: "Being prepared / packed" },
  handover: { label: "Handover", description: "Ready for the driver" },
  picked_up: { label: "On the way", description: "Driver picked up" }
};

export function LiveBoard() {
  const { data, isLoading } = useLiveOrders();

  const orders = data ?? [];
  const byStep = new Map<string, typeof orders>();
  for (const step of STEP_ORDER) {
    byStep.set(step, orders.filter((o) => o.order_status === step));
  }
  const delayed = orders.filter((o) => o.delayed);
  const noDriver = orders.filter((o) => o.delivery_status === "no_driver");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Board"
        description="Active orders by step, refreshed continuously"
        actions={
          <Badge variant="outline" className="gap-1.5">
            <RadioIcon className="size-3.5 animate-pulse text-emerald-500" />
            {formatNumber(orders.length)} active
          </Badge>
        }
      />

      {(delayed.length > 0 || noDriver.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {delayed.length > 0 && (
            <Badge variant="destructive" className="gap-1.5">
              <AlertTriangleIcon className="size-3.5" /> {delayed.length} delayed
            </Badge>
          )}
          {noDriver.length > 0 && (
            <Badge variant="destructive" className="gap-1.5">
              {noDriver.length} without driver
            </Badge>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {STEP_ORDER.map((s) => (
            <Skeleton key={s} className="h-64" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {STEP_ORDER.map((step) => (
            <LiveColumn
              key={step}
              step={step}
              orders={byStep.get(step) ?? []}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function LiveColumn({ step, orders }: { step: string; orders: LiveOrder[] }) {
  const meta = STEP_META[step];
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-sm">
          <span>{meta.label}</span>
          <Badge variant="secondary">{orders.length}</Badge>
        </CardTitle>
        <p className="text-muted-foreground text-xs font-normal">{meta.description}</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {orders.length ? (
          orders.map((o) => (
            <Link
              key={o.id}
              href={`/dashboard/orders/${o.id}`}
              className="block rounded-lg border p-3 transition-colors hover:bg-accent">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">#{o.id}</span>
                {o.delayed && <AlertTriangleIcon className="size-4 text-red-500" />}
              </div>
              <p className="text-muted-foreground truncate text-xs">
                {o.store?.name ?? "—"}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <DeliveryStatusBadge status={o.delivery_status} />
              </div>
              <p className="text-muted-foreground mt-1 text-[11px]">
                {formatDateTime(o.created_at)}
              </p>
            </Link>
          ))
        ) : (
          <p className="text-muted-foreground py-6 text-center text-xs">Empty</p>
        )}
      </CardContent>
    </Card>
  );
}
