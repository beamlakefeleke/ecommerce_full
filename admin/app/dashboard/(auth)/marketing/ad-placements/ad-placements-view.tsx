"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useAdPlacements, useUpsertAdPlacement } from "@/hooks/queries/use-marketing";
import type { AdPlacementRow } from "@/lib/api/endpoints/marketing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatBirr } from "@/lib/format";

export function AdPlacementsView() {
  const { data, isLoading } = useAdPlacements();
  const [editing, setEditing] = useState<AdPlacementRow | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ad Placements"
        description="Slots and daily prices vendors pay for banners and product boosts"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New placement
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Price / day</TableHead>
                <TableHead>Slots</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setEditing(p)}>
                    <TableCell className="font-mono text-xs">{p.code}</TableCell>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {p.kind === "banner" ? "Banner" : "Boost"}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatBirr(p.price_per_day)}</TableCell>
                    <TableCell>{p.active_ads} / {p.max_active_slots}</TableCell>
                    <TableCell>{p.min_days}–{p.max_days}</TableCell>
                    <TableCell>
                      <Badge variant={p.status ? "default" : "secondary"}>
                        {p.status ? "On" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="size-7">
                        <PencilIcon className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground h-24 text-center">
                    No placements — vendors cannot buy ads until you define slots.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <PlacementDialog
        row={editing}
        openOverride={open}
        onClose={() => {
          setEditing(null);
          setOpen(false);
        }}
      />
    </div>
  );
}

function PlacementDialog({
  row,
  openOverride,
  onClose
}: {
  row: AdPlacementRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertAdPlacement();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("banner");
  const [price, setPrice] = useState("");
  const [slots, setSlots] = useState("5");
  const [minDays, setMinDays] = useState("1");
  const [maxDays, setMaxDays] = useState("90");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = row ? String(row.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (row) {
      setCode(row.code);
      setName(row.name);
      setKind(row.kind);
      setPrice(String(row.price_per_day));
      setSlots(String(row.max_active_slots));
      setMinDays(String(row.min_days));
      setMaxDays(String(row.max_days));
    } else {
      setCode("");
      setName("");
      setKind("banner");
      setPrice("");
      setSlots("5");
      setMinDays("1");
      setMaxDays("90");
    }
  }

  const valid = code.trim() && name.trim() && price !== "" && Number(price) > 0;

  return (
    <Dialog open={openOverride || !!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? "Edit placement" : "New ad placement"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="home_top" />
            </div>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Home top slider" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Kind</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="banner">Banner</SelectItem>
                  <SelectItem value="product_boost">Product boost</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Price per day (ETB)</Label>
              <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Max slots</Label>
              <Input type="number" value={slots} onChange={(e) => setSlots(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Min days</Label>
              <Input type="number" value={minDays} onChange={(e) => setMinDays(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max days</Label>
              <Input type="number" value={maxDays} onChange={(e) => setMaxDays(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !valid}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(row ? { id: row.id } : {}),
                code: code.trim().toLowerCase(),
                name: name.trim(),
                kind: kind as "banner" | "product_boost",
                price_per_day: Number(price),
                max_active_slots: Number(slots) || 5,
                min_days: Number(minDays) || 1,
                max_days: Number(maxDays) || 90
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
