"use client";

import Link from "next/link";
import { ArrowLeftIcon, StoreIcon, BikeIcon, UserIcon, MapPinIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { OrderStatusBadge, DeliveryStatusBadge } from "@/components/shared/order-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { formatBirr, formatDateTime } from "@/lib/format";
import { useOrderDetail } from "@/hooks/queries/use-orders";
import { OrderTimeline } from "./order-timeline";
import { OrderActions } from "./order-actions";

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}

export function OrderDetail({ id }: { id: number }) {
  const { data, isLoading, isError } = useOrderDetail(id);

  if (isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            Order not found or failed to load.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  const { order, details, timeline } = data;
  const driverName = order.delivery_man
    ? [order.delivery_man.f_name, order.delivery_man.l_name].filter(Boolean).join(" ")
    : null;

  const itemsTotal = details.reduce((sum, d) => sum + d.price * d.quantity, 0);

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={`Order #${order.id}`}
        description={`Placed ${formatDateTime(order.created_at)}`}
        actions={
          <div className="flex items-center gap-2">
            <OrderStatusBadge status={order.order_status} />
            <DeliveryStatusBadge status={order.delivery_status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Line items */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Items ({order.details_count})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {details.map((line) => {
                const snapshot = line.item_snapshot as { name?: string } | null;
                return (
                  <div key={line.id} className="flex items-center justify-between text-sm">
                    <span>
                      {snapshot?.name ?? `Item #${line.item_id}`}
                      <span className="text-muted-foreground"> × {line.quantity}</span>
                    </span>
                    <span>{formatBirr(line.price * line.quantity)}</span>
                  </div>
                );
              })}
              {details.length === 0 && (
                <p className="text-muted-foreground text-sm">No line items recorded.</p>
              )}
            </CardContent>
          </Card>

          {/* Money breakdown */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Row label="Items subtotal" value={formatBirr(itemsTotal)} />
              <Row label="Delivery charge" value={formatBirr(order.delivery_charge)} />
              <Row label="Tax" value={formatBirr(order.total_tax_amount)} />
              <Row label="Store discount" value={`− ${formatBirr(order.store_discount_amount)}`} />
              <Row label="Coupon discount" value={`− ${formatBirr(order.coupon_discount_amount)}`} />
              <Row label="Driver tips" value={formatBirr(order.dm_tips)} />
              <Separator className="my-2" />
              <Row label="Order total" value={formatBirr(order.order_amount)} strong />
              <div className="text-muted-foreground pt-1 text-xs capitalize">
                {order.payment_method?.replace(/_/g, " ") ?? "—"} · {order.payment_status ?? "—"}
              </div>
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <OrderTimeline steps={timeline} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <OrderActions order={order} />

          {/* Parties */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Parties</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <StoreIcon className="text-muted-foreground mt-0.5 size-4" />
                <div>
                  <p className="font-medium">Store</p>
                  {order.store ? (
                    <Link href={`/dashboard/vendors`} className="text-primary hover:underline">
                      {order.store.name ?? `Store #${order.store.id}`}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <UserIcon className="text-muted-foreground mt-0.5 size-4" />
                <div>
                  <p className="font-medium">Customer</p>
                  <p>{order.delivery_address?.contact_person_name ?? "—"}</p>
                  {order.delivery_address?.contact_person_number && (
                    <p className="text-muted-foreground">
                      {order.delivery_address.contact_person_number}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BikeIcon className="text-muted-foreground mt-0.5 size-4" />
                <div>
                  <p className="font-medium">Driver</p>
                  <p>{driverName ?? <span className="text-muted-foreground">Not assigned</span>}</p>
                </div>
              </div>
              {order.delivery_address?.address && (
                <div className="flex items-start gap-3">
                  <MapPinIcon className="text-muted-foreground mt-0.5 size-4" />
                  <div>
                    <p className="font-medium">Delivery address</p>
                    <p className="text-muted-foreground">{order.delivery_address.address}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit">
      <Link href="/dashboard/orders">
        <ArrowLeftIcon className="size-4" /> Back to orders
      </Link>
    </Button>
  );
}
