"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import {
  useDmVehicles,
  useUpsertDmVehicle,
  useUpsertVehicleClass,
  useVehicleClasses
} from "@/hooks/queries/use-catalog";
import type { DmVehicleRow, VehicleClassRow } from "@/lib/api/endpoints/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBirr, formatNumber } from "@/lib/format";

export function VehicleClassesView() {
  const classes = useVehicleClasses();
  const dmVehicles = useDmVehicles();
  const [editingClass, setEditingClass] = useState<VehicleClassRow | null>(null);
  const [classOpen, setClassOpen] = useState(false);
  const [editingDm, setEditingDm] = useState<DmVehicleRow | null>(null);
  const [dmOpen, setDmOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vehicle Classes"
        description="Delivery capacity tiers and driver vehicle types"
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            Delivery classes
            <Button size="sm" variant="outline" onClick={() => setClassOpen(true)}>
              <PlusIcon className="size-4" /> New class
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Rank</TableHead>
                <TableHead>Max weight</TableHead>
                <TableHead>Fares (base / per km)</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {classes.isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (classes.data ?? []).length ? (
                (classes.data ?? []).map((v) => (
                  <TableRow key={v.id} className="cursor-pointer" onClick={() => setEditingClass(v)}>
                    <TableCell className="font-mono text-xs">{v.code}</TableCell>
                    <TableCell className="font-medium">{v.name}</TableCell>
                    <TableCell>{v.rank}</TableCell>
                    <TableCell>{v.max_weight_kg != null ? `${formatNumber(v.max_weight_kg)} kg` : "—"}</TableCell>
                    <TableCell>
                      {formatBirr(v.base_fare)} / {formatBirr(v.per_km_fare)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={v.status ? "default" : "secondary"}>
                        {v.status ? "On" : "Off"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                    No vehicle classes.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            Driver vehicle types
            <Button size="sm" variant="outline" onClick={() => setDmOpen(true)}>
              <PlusIcon className="size-4" /> New type
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Type</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Extra charge</TableHead>
                <TableHead>Coverage (start / max)</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {dmVehicles.isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (dmVehicles.data ?? []).length ? (
                (dmVehicles.data ?? []).map((d) => (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => setEditingDm(d)}>
                    <TableCell className="font-medium capitalize">{d.type}</TableCell>
                    <TableCell>
                      {d.vehicle_class_id
                        ? (classes.data ?? []).find((c) => c.id === d.vehicle_class_id)?.name ?? `#${d.vehicle_class_id}`
                        : "—"}
                    </TableCell>
                    <TableCell>{formatBirr(d.extra_charges)}</TableCell>
                    <TableCell>
                      {formatNumber(d.starting_coverage_area)} / {formatNumber(d.maximum_coverage_area)} km
                    </TableCell>
                    <TableCell>
                      <Badge variant={d.status ? "default" : "secondary"}>
                        {d.status ? "On" : "Off"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                    No driver vehicle types.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <VehicleClassDialog
        row={editingClass}
        openOverride={classOpen}
        onClose={() => {
          setEditingClass(null);
          setClassOpen(false);
        }}
      />
      <DmVehicleDialog
        row={editingDm}
        openOverride={dmOpen}
        onClose={() => {
          setEditingDm(null);
          setDmOpen(false);
        }}
      />
    </div>
  );
}

function VehicleClassDialog({
  row,
  openOverride,
  onClose
}: {
  row: VehicleClassRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertVehicleClass();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [rank, setRank] = useState("0");
  const [maxWeight, setMaxWeight] = useState("");
  const [baseFare, setBaseFare] = useState("0");
  const [perKm, setPerKm] = useState("0");
  const [minFare, setMinFare] = useState("0");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = row ? String(row.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (row) {
      setCode(row.code);
      setName(row.name);
      setRank(String(row.rank));
      setMaxWeight(row.max_weight_kg != null ? String(row.max_weight_kg) : "");
      setBaseFare(String(row.base_fare));
      setPerKm(String(row.per_km_fare));
      setMinFare(String(row.minimum_fare));
    } else {
      setCode("");
      setName("");
      setRank("0");
      setMaxWeight("");
      setBaseFare("0");
      setPerKm("0");
      setMinFare("0");
    }
  }

  return (
    <Dialog open={openOverride || !!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? "Edit class" : "New vehicle class"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="bike" />
            </div>
            <div className="col-span-2 space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Motorbike" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Rank (order)</Label>
              <Input type="number" value={rank} onChange={(e) => setRank(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max weight (kg)</Label>
              <Input type="number" value={maxWeight} onChange={(e) => setMaxWeight(e.target.value)} placeholder="optional" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Base fare</Label>
              <Input type="number" value={baseFare} onChange={(e) => setBaseFare(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Per km</Label>
              <Input type="number" value={perKm} onChange={(e) => setPerKm(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Minimum</Label>
              <Input type="number" value={minFare} onChange={(e) => setMinFare(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !code.trim() || !name.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(row ? { id: row.id } : {}),
                code: code.trim().toLowerCase(),
                name: name.trim(),
                rank: Number(rank) || 0,
                ...(maxWeight ? { max_weight_kg: Number(maxWeight) } : {}),
                base_fare: Number(baseFare) || 0,
                per_km_fare: Number(perKm) || 0,
                minimum_fare: Number(minFare) || 0
              });
              onClose();
            }}>
            {upsert.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DmVehicleDialog({
  row,
  openOverride,
  onClose
}: {
  row: DmVehicleRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertDmVehicle();
  const classes = useVehicleClasses();
  const [type, setType] = useState("");
  const [classId, setClassId] = useState("");
  const [extra, setExtra] = useState("0");
  const [startArea, setStartArea] = useState("0");
  const [maxArea, setMaxArea] = useState("0");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = row ? String(row.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (row) {
      setType(row.type);
      setClassId(row.vehicle_class_id ? String(row.vehicle_class_id) : "");
      setExtra(String(row.extra_charges));
      setStartArea(String(row.starting_coverage_area));
      setMaxArea(String(row.maximum_coverage_area));
    } else {
      setType("");
      setClassId("");
      setExtra("0");
      setStartArea("0");
      setMaxArea("0");
    }
  }

  return (
    <Dialog open={openOverride || !!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? "Edit vehicle type" : "New driver vehicle type"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Type (shown to drivers)</Label>
            <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="e.g. Motorcycle" />
          </div>
          <div className="space-y-2">
            <Label>Vehicle class</Label>
            <Select value={classId || "none"} onValueChange={(v) => setClassId(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Pick a class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not linked</SelectItem>
                {(classes.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Extra charge</Label>
              <Input type="number" value={extra} onChange={(e) => setExtra(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Start area (km)</Label>
              <Input type="number" value={startArea} onChange={(e) => setStartArea(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max area (km)</Label>
              <Input type="number" value={maxArea} onChange={(e) => setMaxArea(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !type.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(row ? { id: row.id } : {}),
                type: type.trim(),
                ...(classId ? { vehicle_class_id: Number(classId) } : {}),
                extra_charges: Number(extra) || 0,
                starting_coverage_area: Number(startArea) || 0,
                maximum_coverage_area: Number(maxArea) || 0
              });
              onClose();
            }}>
            {upsert.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
