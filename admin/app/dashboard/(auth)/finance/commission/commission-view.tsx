"use client";

import { useMemo, useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useCategoryTree, useModules } from "@/hooks/queries/use-catalog";
import { useVendors } from "@/hooks/queries/use-users";
import { useCommissionRules, useDeleteRule, useUpsertRule } from "@/hooks/queries/use-finance";
import type { CommissionRule } from "@/lib/api/endpoints/finance";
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

type Scope = CommissionRule["scope"];

function flattenCategories(
  nodes: { id: number; name: string; children: unknown[] }[],
  depth = 0,
  acc: { id: number; label: string }[] = []
) {
  for (const n of nodes) {
    acc.push({ id: n.id, label: `${"— ".repeat(depth)}${n.name}` });
    flattenCategories(n.children as never, depth + 1, acc);
  }
  return acc;
}

export function CommissionView() {
  const rules = useCommissionRules();
  const del = useDeleteRule();
  const [editing, setEditing] = useState<CommissionRule | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const scopeLabel: Record<Scope, string> = {
    global: "Global",
    module: "Module",
    category: "Category",
    store: "Store"
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commission"
        description="Resolution: store → category → module → global. Rates snapshot per order."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon className="size-4" /> New rule
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Scope</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Order %</TableHead>
                <TableHead>Delivery %</TableHead>
                <TableHead>Taxi %</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (rules.data ?? []).length ? (
                (rules.data ?? []).map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => setEditing(r)}>
                    <TableCell><Badge variant="secondary">{scopeLabel[r.scope]}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.scope === "global"
                        ? "—"
                        : r.module_id
                          ? `Module #${r.module_id}`
                          : r.category_id
                            ? `Category #${r.category_id}`
                            : `Store #${r.store_id}`}
                    </TableCell>
                    <TableCell className="font-medium">{r.order_commission_percent}%</TableCell>
                    <TableCell>{r.delivery_commission_percent}%</TableCell>
                    <TableCell>{r.taxi_commission_percent ?? "—"}</TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title="Delete this rule?"
                        description="Scopes below it fall back to the next level up."
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(r.id)}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-red-600"
                            disabled={r.scope === "global"}
                            onClick={(e) => e.stopPropagation()}
                            title={r.scope === "global" ? "The global rule cannot be deleted" : "Delete"}>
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
                    No rules yet — create the global one first.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <RuleDialog
        rule={editing}
        openOverride={createOpen}
        onClose={() => {
          setEditing(null);
          setCreateOpen(false);
        }}
      />
    </div>
  );
}

function RuleDialog({
  rule,
  openOverride,
  onClose
}: {
  rule: CommissionRule | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertRule();
  const modules = useModules();
  const categories = useCategoryTree();
  const vendors = useVendors({ offset: 1 });

  const [scope, setScope] = useState<Scope>("global");
  const [moduleId, setModuleId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [orderPercent, setOrderPercent] = useState("");
  const [deliveryPercent, setDeliveryPercent] = useState("");
  const [taxiPercent, setTaxiPercent] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = rule ? String(rule.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (rule) {
      setScope(rule.scope);
      setModuleId(rule.module_id ? String(rule.module_id) : "");
      setCategoryId(rule.category_id ? String(rule.category_id) : "");
      setStoreId(rule.store_id ? String(rule.store_id) : "");
      setOrderPercent(String(rule.order_commission_percent));
      setDeliveryPercent(String(rule.delivery_commission_percent));
      setTaxiPercent(rule.taxi_commission_percent != null ? String(rule.taxi_commission_percent) : "");
    } else {
      setScope("global");
      setModuleId("");
      setCategoryId("");
      setStoreId("");
      setOrderPercent("");
      setDeliveryPercent("");
      setTaxiPercent("");
    }
  }

  const categoryOptions = useMemo(() => flattenCategories(categories.data ?? []), [categories.data]);
  const storeOptions = useMemo(
    () => (vendors.data?.data ?? []).flatMap((v) => v.stores.map((s) => ({ id: s.id, label: `${s.name} (${v.f_name})` }))),
    [vendors.data]
  );

  const valid =
    orderPercent !== "" &&
    Number(orderPercent) >= 0 &&
    (scope === "global" ||
      (scope === "module" && !!moduleId) ||
      (scope === "category" && !!categoryId) ||
      (scope === "store" && !!storeId));

  return (
    <Dialog open={openOverride || !!rule} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rule ? "Edit rule" : "New commission rule"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Scope</Label>
            <Select value={scope} onValueChange={(v) => setScope(v as Scope)} disabled={rule?.scope === "global"}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="global">Global default</SelectItem>
                <SelectItem value="module">Module</SelectItem>
                <SelectItem value="category">Category</SelectItem>
                <SelectItem value="store">Store</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {scope === "module" && (
            <div className="space-y-2">
              <Label>Module</Label>
              <Select value={moduleId} onValueChange={setModuleId}>
                <SelectTrigger><SelectValue placeholder="Pick a module" /></SelectTrigger>
                <SelectContent>
                  {(modules.data ?? []).map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {scope === "category" && (
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger><SelectValue placeholder="Pick a category" /></SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {scope === "store" && (
            <div className="space-y-2">
              <Label>Store</Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger><SelectValue placeholder="Pick a store" /></SelectTrigger>
                <SelectContent>
                  {storeOptions.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Order %</Label>
              <Input type="number" value={orderPercent} onChange={(e) => setOrderPercent(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Delivery %</Label>
              <Input type="number" value={deliveryPercent} onChange={(e) => setDeliveryPercent(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Taxi %</Label>
              <Input type="number" value={taxiPercent} onChange={(e) => setTaxiPercent(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !valid}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(rule ? { id: rule.id } : {}),
                scope,
                ...(scope === "module" && moduleId ? { module_id: Number(moduleId) } : {}),
                ...(scope === "category" && categoryId ? { category_id: Number(categoryId) } : {}),
                ...(scope === "store" && storeId ? { store_id: Number(storeId) } : {}),
                order_commission_percent: Number(orderPercent),
                delivery_commission_percent: Number(deliveryPercent) || 0,
                ...(taxiPercent !== "" ? { taxi_commission_percent: Number(taxiPercent) } : {})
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
