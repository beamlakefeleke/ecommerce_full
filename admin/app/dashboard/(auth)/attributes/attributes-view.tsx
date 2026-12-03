"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useAttributes, useDeleteAttribute, useUpsertAttribute } from "@/hooks/queries/use-catalog";
import type { AttributeRow } from "@/lib/api/endpoints/catalog";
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

const ATTRIBUTE_TYPES = ["text", "number", "select", "multiselect", "boolean", "color"];

export function AttributesView() {
  const { data, isLoading } = useAttributes();
  const [editing, setEditing] = useState<AttributeRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const del = useDeleteAttribute();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attributes"
        description="Product attribute definitions assigned to categories"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon className="size-4" /> New attribute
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
                <TableHead>Type</TableHead>
                <TableHead>Flags</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => setEditing(a)}>
                    <TableCell className="font-mono text-xs">{a.code}</TableCell>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell><Badge variant="secondary">{a.type}</Badge></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {a.is_filterable && <Badge variant="outline">Filter</Badge>}
                        {a.is_variant_axis && <Badge variant="outline">Variant</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title={`Delete "${a.name}"?`}
                        description="Categories using it will lose the assignment."
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(a.id)}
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
                  <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                    No attributes defined.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <AttributeDialog
        attribute={editing}
        openOverride={createOpen ? "new" : null}
        onClose={() => {
          setEditing(null);
          setCreateOpen(false);
        }}
      />
    </div>
  );
}

function AttributeDialog({
  attribute,
  openOverride,
  onClose
}: {
  attribute: AttributeRow | null;
  openOverride: "new" | null;
  onClose: () => void;
}) {
  const upsert = useUpsertAttribute();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("text");
  const [options, setOptions] = useState("");
  const [filterable, setFilterable] = useState(true);
  const [variantAxis, setVariantAxis] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = openOverride === "new" ? "new" : attribute ? String(attribute.id) : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (attribute) {
      setCode(attribute.code);
      setName(attribute.name);
      setType(attribute.type);
      setOptions((attribute.options ?? []).join(", "));
      setFilterable(attribute.is_filterable);
      setVariantAxis(attribute.is_variant_axis);
    } else {
      setCode("");
      setName("");
      setType("text");
      setOptions("");
      setFilterable(true);
      setVariantAxis(false);
    }
  }

  const open = openOverride === "new" || !!attribute;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{attribute ? "Edit attribute" : "New attribute"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="size" />
            </div>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Size" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ATTRIBUTE_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {["select", "multiselect"].includes(type) && (
            <div className="space-y-2">
              <Label>Options (comma-separated)</Label>
              <Input value={options} onChange={(e) => setOptions(e.target.value)} placeholder="S, M, L, XL" />
            </div>
          )}
          <div className="flex items-center justify-between">
            <Label className="font-normal">Filterable</Label>
            <Switch checked={filterable} onCheckedChange={setFilterable} />
          </div>
          <div className="flex items-center justify-between">
            <Label className="font-normal">Variant axis</Label>
            <Switch checked={variantAxis} onCheckedChange={setVariantAxis} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !code.trim() || !name.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(attribute ? { id: attribute.id } : {}),
                code: code.trim().toLowerCase(),
                name: name.trim(),
                type,
                is_filterable: filterable,
                is_variant_axis: variantAxis,
                ...(options.trim() && ["select", "multiselect"].includes(type)
                  ? { options: options.split(",").map((o) => o.trim()).filter(Boolean) }
                  : {})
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
