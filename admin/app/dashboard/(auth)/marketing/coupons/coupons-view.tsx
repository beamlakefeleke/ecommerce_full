"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useModules } from "@/hooks/queries/use-catalog";
import { useCoupons, useDeleteCoupon, useUpsertCoupon } from "@/hooks/queries/use-marketing";
import type { CouponRow } from "@/lib/api/endpoints/marketing";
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
import { formatDate } from "@/lib/format";

export function CouponsView() {
  const { data, isLoading } = useCoupons();
  const del = useDeleteCoupon();
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupons"
        description="Platform coupons customers apply at checkout"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New coupon
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Code</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Min purchase</TableHead>
                <TableHead>Window</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((c) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => setEditing(c)}>
                    <TableCell className="font-mono text-xs font-medium">{c.code}</TableCell>
                    <TableCell>{c.title ?? "—"}</TableCell>
                    <TableCell>
                      {c.discount_type === "percent" ? `${c.discount}%` : `${c.discount}`}
                    </TableCell>
                    <TableCell>{c.min_purchase}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {c.start_date ? formatDate(c.start_date) : "—"} → {c.expire_date ? formatDate(c.expire_date) : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.status ? "default" : "secondary"}>
                        {c.status ? "Active" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title={`Delete coupon ${c.code}?`}
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(c.id)}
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
                  <TableCell colSpan={7} className="text-muted-foreground h-24 text-center">
                    No coupons.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CouponDialog
        coupon={editing}
        openOverride={open}
        onClose={() => {
          setEditing(null);
          setOpen(false);
        }}
      />
    </div>
  );
}

function CouponDialog({
  coupon,
  openOverride,
  onClose
}: {
  coupon: CouponRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertCoupon();
  const modules = useModules();

  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [couponType, setCouponType] = useState("default");
  const [minPurchase, setMinPurchase] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("0");
  const [limit, setLimit] = useState("");
  const [startDate, setStartDate] = useState("");
  const [expireDate, setExpireDate] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = coupon ? String(coupon.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (coupon) {
      setTitle(coupon.title ?? "");
      setCode(coupon.code);
      setDiscount(String(coupon.discount));
      setDiscountType(coupon.discount_type);
      setCouponType(coupon.coupon_type);
      setMinPurchase(String(coupon.min_purchase));
      setMaxDiscount(String(coupon.max_discount));
      setLimit(coupon.limit != null ? String(coupon.limit) : "");
      setStartDate(coupon.start_date?.slice(0, 10) ?? "");
      setExpireDate(coupon.expire_date?.slice(0, 10) ?? "");
      setModuleId(coupon.coupon_type ? "" : "");
    } else {
      setTitle("");
      setCode("");
      setDiscount("");
      setDiscountType("percent");
      setCouponType("default");
      setMinPurchase("0");
      setMaxDiscount("0");
      setLimit("");
      setStartDate("");
      setExpireDate("");
      setModuleId("");
    }
  }

  const valid = code.trim().length > 0 && discount !== "" && Number(discount) > 0;

  return (
    <Dialog open={openOverride || !!coupon} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{coupon ? "Edit coupon" : "New coupon"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SUMMER25" />
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Summer sale" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Discount</Label>
              <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={discountType} onValueChange={setDiscountType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">Percent</SelectItem>
                  <SelectItem value="amount">Amount</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Coupon type</Label>
              <Select value={couponType} onValueChange={setCouponType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  <SelectItem value="free_delivery">Free delivery</SelectItem>
                  <SelectItem value="first_order">First order</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Min purchase</Label>
              <Input type="number" value={minPurchase} onChange={(e) => setMinPurchase(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max discount</Label>
              <Input type="number" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Usage limit</Label>
              <Input type="number" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="∞" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Starts</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Expires</Label>
              <Input type="date" value={expireDate} onChange={(e) => setExpireDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Module (optional)</Label>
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
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !valid}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(coupon ? { id: coupon.id } : {}),
                title: title.trim() || null,
                code: code.trim().toUpperCase(),
                discount: Number(discount),
                discount_type: discountType,
                coupon_type: couponType,
                min_purchase: Number(minPurchase) || 0,
                max_discount: Number(maxDiscount) || 0,
                ...(limit ? { limit: Number(limit) } : {}),
                ...(startDate ? { start_date: startDate } : {}),
                ...(expireDate ? { expire_date: expireDate } : {}),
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
