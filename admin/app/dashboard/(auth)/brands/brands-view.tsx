"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useBrands, useDeleteBrand, useUpsertBrand, useModules } from "@/hooks/queries/use-catalog";
import type { BrandRow } from "@/lib/api/endpoints/catalog";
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

export function BrandsView() {
  const [moduleFilter, setModuleFilter] = useState("all");
  const { data, isLoading } = useBrands(moduleFilter === "all" ? undefined : Number(moduleFilter));
  const modules = useModules();
  const [editing, setEditing] = useState<BrandRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const del = useDeleteBrand();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Brands"
        description="Product brands used on items"
        actions={
          <>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Module" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                {(modules.data ?? []).map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon className="size-4" /> New brand
            </Button>
          </>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((b) => (
                  <TableRow key={b.id} className="cursor-pointer" onClick={() => setEditing(b)}>
                    <TableCell className="font-medium">{b.name}</TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">{b.slug}</TableCell>
                    <TableCell>
                      <Badge variant={b.status ? "default" : "secondary"}>
                        {b.status ? "Active" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title={`Delete "${b.name}"?`}
                        description="The brand is soft-deleted and hidden from selection."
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
                  <TableCell colSpan={4} className="text-muted-foreground h-24 text-center">
                    No brands.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <BrandDialog
        brand={editing}
        openOverride={createOpen ? "new" : null}
        onClose={() => {
          setEditing(null);
          setCreateOpen(false);
        }}
      />
    </div>
  );
}

function BrandDialog({
  brand,
  openOverride,
  onClose
}: {
  brand: BrandRow | null;
  openOverride: "new" | null;
  onClose: () => void;
}) {
  const upsert = useUpsertBrand();
  const modules = useModules();
  const [name, setName] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = openOverride === "new" ? "new" : brand ? String(brand.id) : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (brand) {
      setName(brand.name);
      setModuleId(brand.module_id ? String(brand.module_id) : "");
    } else {
      setName("");
      setModuleId("");
    }
  }

  return (
    <Dialog open={openOverride === "new" || !!brand} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{brand ? "Edit brand" : "New brand"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Samsung" />
          </div>
          <div className="space-y-2">
            <Label>Module (optional)</Label>
            <Select value={moduleId || "none"} onValueChange={(v) => setModuleId(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Any module" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Any module</SelectItem>
                {(modules.data ?? []).map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !name.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(brand ? { id: brand.id } : {}),
                name: name.trim(),
                ...(moduleId ? { module_id: Number(moduleId) } : {})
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
