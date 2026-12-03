"use client";

import dynamic from "next/dynamic";

// Leaflet needs the window — load client-only.
export const ZonesLoader = dynamic(() => import("./zones-map").then((m) => m.ZonesMap), {
  ssr: false,
  loading: () => <div className="bg-muted/40 h-[70vh] w-full animate-pulse rounded-lg" />
});
