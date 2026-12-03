"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useModules, useZones } from "@/hooks/queries/use-catalog";
import { useBanners, useDeleteBanner, useUpsertBanner } from "@/hooks/queries/use-marketing";
import type { BannerRow } from "@/lib/api/endpoints/marketing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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

const BACKEND_ORIGIN = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:3000";

export function BannersView() {
  const { data, isLoading } = useBanners();
  const del = useDeleteBanner();
  const [editing, setEditing] = useState<BannerRow | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Banners"
        description="House banners shown in the customer app (paid/sponsored ones are managed via approvals)"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New banner
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Image</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Module</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}><Skeleton className="h-12 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((b) => (
                  <TableRow key={b.id} className="cursor-pointer" onClick={() => setEditing(b)}>
                    <TableCell>
                      {b.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={b.image.startsWith("http") ? b.image : BACKEND_ORIGIN + b.image}
                          alt={b.title ?? "banner"}
                          className="h-10 w-20 rounded object-cover"
                        />
                      ) : (
                        <span className="text-muted-foreground text-xs">no image</span>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{b.title ?? "—"}</TableCell>
                    <TableCell><Badge variant="secondary">{b.type}</Badge></TableCell>
                    <TableCell>{b.module_id ? `#${b.module_id}` : "all"}</TableCell>
                    <TableCell>
                      <Badge variant={b.status ? "default" : "secondary"}>
                        {b.status ? "Live" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title="Delete this banner?"
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(b.id)}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-red-600"
                            onClick={(e) => e.stopPropagation()}>
                            <Trash2Icon className="size-3.5" />
                          </Button>
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                    No banners.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <BannerDialog
        banner={editing}
        openOverride={open}
        onClose={() => {
          setEditing(null);
          setOpen(false);
        }}
      />
    </div>
  );
}

function BannerDialog({
  banner,
  openOverride,
  onClose
}: {
  banner: BannerRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertBanner();
  const modules = useModules();
  const zones = useZones();

  const [title, setTitle] = useState("");
  const [type, setType] = useState("default");
  const [image, setImage] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [status, setStatus] = useState(true);
  const [position, setPosition] = useState("0");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = banner ? String(banner.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (banner) {
      setTitle(banner.title ?? "");
      setType(banner.type);
      setImage(banner.image ?? "");
      setModuleId(banner.module_id ? String(banner.module_id) : "");
      setZoneId(banner.zone_id ? String(banner.zone_id) : "");
      setStatus(banner.status);
      setPosition(String(banner.position));
    } else {
      setTitle("");
      setType("default");
      setImage("");
      setModuleId("");
      setZoneId("");
      setStatus(true);
      setPosition("0");
    }
  }

  return (
    <Dialog open={openOverride || !!banner} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{banner ? "Edit banner" : "New banner"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Image (path or URL)</Label>
            <Input value={image} onChange={(e) => setImage(e.target.value)} placeholder="/uploads/banners/sale.jpg" />
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image.startsWith("http") ? image : BACKEND_ORIGIN + image}
                alt="preview"
                className="h-24 w-full rounded-md border object-cover"
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  <SelectItem value="store_wise">Store-wise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Position</Label>
              <Input type="number" value={position} onChange={(e) => setPosition(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Module</Label>
              <Select value={moduleId || "none"} onValueChange={(v) => setModuleId(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="All modules" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All modules</SelectItem>
                  {(modules.data ?? []).map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Zone</Label>
              <Select value={zoneId || "none"} onValueChange={(v) => setZoneId(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="All zones" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All zones</SelectItem>
                  {(zones.data ?? []).map((z) => (
                    <SelectItem key={z.id} value={String(z.id)}>{z.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label className="font-normal">Live</Label>
            <Switch checked={status} onCheckedChange={setStatus} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !image.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(banner ? { id: banner.id } : {}),
                title: title.trim() || null,
                type,
                image: image.trim(),
                ...(moduleId ? { module_id: Number(moduleId) } : {}),
                ...(zoneId ? { zone_id: Number(zoneId) } : {}),
                status,
                position: Number(position) || 0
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
