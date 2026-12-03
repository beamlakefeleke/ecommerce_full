"use client";

import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderStatusBadge } from "@/components/shared/order-status-badge";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useLiveOrders } from "@/hooks/queries/use-orders";
import type { LiveOrder } from "@/lib/api/endpoints/orders";

/** Addis Ababa centre — sensible default viewport for the platform. */
const DEFAULT_CENTER: [number, number] = [9.0192, 38.7525];

function orderIcon(status: string, delayed: boolean): L.DivIcon {
  const color =
    status === "picked_up"
      ? "#0891b2"
      : status === "pending"
        ? "#d97706"
        : status === "delivered"
          ? "#059669"
          : "#4f46e5";
  const ring = delayed ? "0 0 0 3px #ef4444" : "none";
  return L.divIcon({
    className: "addismart-pin",
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:${color};border:2px #fff;box-shadow:${ring};box-shadow:0 0 0 3px ${ring === "none" ? "transparent" : "#ef4444"};"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7]
  });
}

const driverIcon = L.divIcon({
  className: "addismart-pin",
  html: `<div style="width:18px;height:18px;border-radius:6px;background:#16a34a;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;font-weight:700;">D</div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9]
});

/** Recenter the map once when orders arrive with coordinates. */
function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const [fitted, setFitted] = useState(false);
  useEffect(() => {
    if (!fitted && points.length > 1) {
      map.fitBounds(L.latLngBounds(points).pad(0.2));
      setFitted(true);
    }
  }, [points, map, fitted]);
  return null;
}

function toCoord(lat: unknown, lng: unknown): [number, number] | null {
  const la = Number(lat);
  const ln = Number(lng);
  return Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0)
    ? [la, ln]
    : null;
}

export function OrdersMapView() {
  const { data, isLoading } = useLiveOrders();
  const orders = data ?? [];

  const orderPoints = orders
    .map((o) => toCoord(o.latitude, o.longitude))
    .filter((c): c is [number, number] => c !== null);

  const driverPoints = orders
    .map((o) => o.delivery_man && toCoord(o.delivery_man.latitude, o.delivery_man.longitude))
    .filter((c): c is [number, number] => c !== null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Map"
        description="Active orders and assigned drivers"
        actions={
          <Badge variant="outline">
            {formatNumber(orders.length)} orders · {formatNumber(driverPoints.length)} drivers
          </Badge>
        }
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <Skeleton className="h-[70vh] w-full rounded-b-lg" />
          ) : (
            <MapContainer
              center={orderPoints[0] ?? DEFAULT_CENTER}
              zoom={orderPoints.length ? 12 : 10}
              className="h-[70vh] w-full rounded-b-lg"
              scrollWheelZoom>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FitBounds points={[...orderPoints, ...driverPoints]} />
              {orders.map((o) => {
                const coord = toCoord(o.latitude, o.longitude);
                if (!coord) return null;
                return (
                  <Marker key={`o-${o.id}`} position={coord} icon={orderIcon(o.order_status, o.delayed)}>
                    <Popup>
                      <OrderPopup order={o} />
                    </Popup>
                  </Marker>
                );
              })}
              {orders.map((o) => {
                const dm = o.delivery_man;
                const coord = dm && toCoord(dm.latitude, dm.longitude);
                if (!dm || !coord) return null;
                return (
                  <Marker key={`d-${dm.id}-${o.id}`} position={coord} icon={driverIcon}>
                    <Popup>
                      <b>{dm.name ?? `Driver #${dm.id}`}</b>
                      <br />
                      On order #{o.id}
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          )}
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-xs">
        Order pins are coloured by step; red ring = delayed. Green squares are assigned
        drivers. Click a pin for details, then open the order from the live board.
      </p>
    </div>
  );
}

function OrderPopup({ order }: { order: LiveOrder }) {
  return (
    <div className="space-y-1 text-xs">
      <b>Order #{order.id}</b>
      <div>{order.store?.name ?? "—"}</div>
      <OrderStatusBadge status={order.order_status} />
      <div>{formatDateTime(order.created_at)}</div>
    </div>
  );
}
