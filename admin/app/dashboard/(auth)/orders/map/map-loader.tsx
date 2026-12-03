"use client";

import dynamic from "next/dynamic";

// Leaflet touches window/DOM at import time — must be loaded client-only.
// `ssr: false` is only allowed in a Client Component, hence this wrapper.
export const OrdersMapLoader = dynamic(
  () => import("./orders-map-view").then((m) => m.OrdersMapView),
  {
    ssr: false,
    loading: () => <div className="bg-muted/40 h-[70vh] w-full animate-pulse rounded-lg" />
  }
);
