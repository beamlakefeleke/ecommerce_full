"use client";

import { useEffect, useMemo, useState } from "react";
import { MapContainer, Polygon, TileLayer, useMapEvents, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { useZones, useCreateZone, useUpdateZoneCoverage } from "@/hooks/queries/use-catalog";
import { formatBirr } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Loader2Icon, PencilIcon, PlusIcon, RotateCcwIcon, SaveIcon, TrashIcon } from "lucide-react";

const DEFAULT_CENTER: [number, number] = [9.0192, 38.7525];

const vertexIcon = L.divIcon({
  className: "addismart-vertex",
  html: `<div style="width:10px;height:10px;border-radius:9999px;background:#2563eb;border:2px solid #fff;box-shadow:0 0 0 2px rgba(37,99,235,.35)"></div>`,
  iconSize: [10, 10],
  iconAnchor: [5, 5]
});

/** Click handler that appends a [lng, lat] vertex while drawing. */
function ClickCollector({ onAdd, active }: { onAdd: (c: [number, number]) => void; active: boolean }) {
  useMapEvents({
    click(e) {
      if (active) onAdd([e.latlng.lng, e.latlng.lat]);
    }
  });
  return null;
}

/** Fit an edited polygon into view. */
function FitTo({ ring }: { ring: number[][] }) {
  const map = useMap();
  useEffect(() => {
    if (ring.length > 1) {
      map.fitBounds(L.latLngBounds(ring.map(([lng, lat]) => L.latLng(lat, lng))).pad(0.25));
    }
  }, [ring, map]);
  return null;
}

/** Extract the outer ring of a zone's GeoJSON polygon. */
function zoneRing(zone: { coordinates: { type: string; coordinates: number[][][] } | null }): number[][] {
  const ring = zone.coordinates?.coordinates?.[0];
  return ring ?? [];
}

export function ZonesMap() {
  const { data: zones, isLoading } = useZones();
  const createZone = useCreateZone();
  const updateZone = useUpdateZoneCoverage();

  // Editor state: drawing a new zone or editing coverage of an existing one.
  const [mode, setMode] = useState<"view" | "new" | "edit">("view");
  const [editId, setEditId] = useState<number | null>(null);
  const [ring, setRing] = useState<number[][]>([]);
  const [name, setName] = useState("");
  const [minShip, setMinShip] = useState("0");
  const [perKm, setPerKm] = useState("0");

  function startNew() {
    setMode("new");
    setEditId(null);
    setRing([]);
    setName("");
  }

  function startEdit(id: number) {
    const zone = zones?.find((z) => z.id === id);
    if (!zone) return;
    setMode("edit");
    setEditId(id);
    setRing(zoneRing(zone));
  }

  function reset() {
    if (mode === "edit" && editId) {
      const zone = zones?.find((z) => z.id === editId);
      setRing(zone ? zoneRing(zone) : []);
    } else {
      setRing([]);
    }
  }

  async function save() {
    if (mode === "new") {
      await createZone.mutateAsync({
        name: name.trim(),
        coordinates: ring,
        minimum_shipping_charge: Number(minShip) || 0,
        per_km_shipping_charge: Number(perKm) || 0
      });
      setMode("view");
    } else if (mode === "edit" && editId) {
      await updateZone.mutateAsync({ id: editId, coordinates: ring });
      setMode("view");
    }
  }

  const drawing = mode !== "view";
  const saveDisabled =
    mode === "new" ? ring.length < 3 || !name.trim() : ring.length < 3;

  const existingRings = useMemo(
    () =>
      (zones ?? [])
        .filter((z) => z.coordinates && (mode !== "edit" || z.id !== editId))
        .map((z) => ({
          id: z.id,
          ring: zoneRing(z),
          name: z.name
        })),
    [zones, mode, editId]
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Zone list / form */}
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              Zones
              <Button size="sm" variant="outline" onClick={startNew} disabled={drawing}>
                <PlusIcon className="size-4" /> New zone
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <Skeleton className="h-40" />
            ) : drawing ? (
              <div className="space-y-3">
                {mode === "new" && (
                  <div className="space-y-2">
                    <Label>Zone name</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bole" />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Min shipping (ETB)</Label>
                        <Input type="number" value={minShip} onChange={(e) => setMinShip(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Per km (ETB)</Label>
                        <Input type="number" value={perKm} onChange={(e) => setPerKm(e.target.value)} />
                      </div>
                    </div>
                  </div>
                )}
                <p className="text-muted-foreground text-xs">
                  {mode === "new" ? "Click the map to add polygon corners (at least 3)." : "Click the map to redraw the coverage corners."}
                </p>
                <p className="text-sm">
                  <Badge variant="secondary">{ring.length} points</Badge>
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={reset} disabled={!ring.length}>
                    <RotateCcwIcon className="size-4" /> Reset
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setMode("view")}>
                    <TrashIcon className="size-4" /> Cancel
                  </Button>
                  <Button size="sm" onClick={save} disabled={saveDisabled || createZone.isPending || updateZone.isPending}>
                    {createZone.isPending || updateZone.isPending ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <SaveIcon className="size-4" />
                    )}
                    Save zone
                  </Button>
                </div>
              </div>
            ) : (zones ?? []).length ? (
              (zones ?? []).map((z) => (
                <div
                  key={z.id}
                  className="hover:bg-accent flex items-center justify-between rounded-md border p-2">
                  <div>
                    <p className="text-sm font-medium">{z.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatBirr(z.minimum_shipping_charge)} min · {formatBirr(z.per_km_shipping_charge)}/km
                      {z.coordinates ? " · polygon set" : " · no polygon"}
                    </p>
                  </div>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => startEdit(z.id)}>
                    <PencilIcon className="size-3.5" />
                  </Button>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground py-6 text-center text-sm">No zones yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Map */}
      <Card className="lg:col-span-2">
        <CardContent className="p-0">
          <MapContainer center={DEFAULT_CENTER} zoom={11} className="h-[70vh] w-full rounded-lg" scrollWheelZoom>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ClickCollector active={drawing} onAdd={(c) => setRing((r) => [...r, c])} />

            {existingRings.map((z) => (
              <Polygon key={z.id} positions={z.ring.map(([lng, lat]) => [lat, lng] as [number, number])} pathOptions={{ color: "#94a3b8", fillOpacity: 0.08 }} />
            ))}

            {ring.length > 2 && (
              <Polygon positions={ring.map(([lng, lat]) => [lat, lng] as [number, number])} pathOptions={{ color: "#2563eb", fillOpacity: 0.2 }} />
            )}
            {ring.map(([lng, lat], i) => (
              <Marker key={i} position={[lat, lng]} icon={vertexIcon} />
            ))}
            {ring.length > 1 && <FitTo ring={ring} />}
          </MapContainer>
        </CardContent>
      </Card>
    </div>
  );
}
