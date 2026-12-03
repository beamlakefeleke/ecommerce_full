"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useModules, useUpsertModule } from "@/hooks/queries/use-catalog";
import type { ModuleRow } from "@/lib/api/endpoints/catalog";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const CAPABILITY_LABELS: Record<string, string> = {
  supports_cart: "Cart",
  inquiry_only: "Inquiry only",
  supports_variants: "Variants",
  supports_returns: "Returns",
  requires_vehicle_class: "Vehicle class",
  item_approval_required: "Item approval"
};

export function ModulesView() {
  const { data, isLoading } = useModules();
  const [editing, setEditing] = useState<ModuleRow | "new" | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modules"
        description="Business types every store belongs to, with capability flags"
        actions={
          <Button onClick={() => setEditing("new")}>
            <PlusIcon className="size-4" /> New module
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Module</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Capabilities</TableHead>
                <TableHead>Status</TableHead>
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
                (data ?? []).map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.module_name}</TableCell>
                    <TableCell className="text-muted-foreground">{m.module_type}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(CAPABILITY_LABELS)
                          .filter(([key]) => (m as unknown as Record<string, boolean>)[key])
                          .map(([, label]) => (
                            <Badge key={label} variant="secondary">{label}</Badge>
                          ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.status ? "default" : "secondary"}>
                        {m.status ? "Active" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="size-7" onClick={() => setEditing(m)}>
                        <PencilIcon className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                    No modules.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ModuleDialog module={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ModuleDialog({ module, onClose }: { module: ModuleRow | "new" | null; onClose: () => void }) {
  const upsert = useUpsertModule();
  const isNew = module === "new";

  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [position, setPosition] = useState("0");
  const [caps, setCaps] = useState<Record<string, boolean>>({
    supports_cart: true,
    inquiry_only: false,
    supports_variants: true,
    supports_returns: false,
    requires_vehicle_class: false,
    item_approval_required: false
  });
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = isNew ? "new" : module ? String(module.id) : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (module && module !== "new") {
      setName(module.module_name);
      setType(module.module_type);
      setPosition(String(module.position));
      setCaps({
        supports_cart: module.supports_cart,
        inquiry_only: module.inquiry_only,
        supports_variants: module.supports_variants,
        supports_returns: module.supports_returns,
        requires_vehicle_class: module.requires_vehicle_class,
        item_approval_required: module.item_approval_required
      });
    } else {
      setName("");
      setType("");
      setPosition("0");
    }
  }

  return (
    <Dialog open={!!module} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? "New module" : "Edit module"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fashion" />
          </div>
          <div className="space-y-2">
            <Label>Type (slug-like)</Label>
            <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="e.g. fashion" />
          </div>
          <div className="space-y-2">
            <Label>Position</Label>
            <Input type="number" value={position} onChange={(e) => setPosition(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Capabilities</Label>
            {Object.entries(CAPABILITY_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <Label className="text-sm font-normal">{label}</Label>
                <Switch
                  checked={!!caps[key]}
                  onCheckedChange={(v) => setCaps((c) => ({ ...c, [key]: v }))}
                />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !name.trim() || !type.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(module !== "new" && module ? { id: module.id } : {}),
                module_name: name.trim(),
                module_type: type.trim().toLowerCase(),
                position: Number(position) || 0,
                ...caps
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
