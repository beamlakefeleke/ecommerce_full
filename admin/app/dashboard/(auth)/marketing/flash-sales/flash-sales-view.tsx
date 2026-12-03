"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, Trash2Icon, ZapIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useFlashSales, useCreateFlashSale, useDeleteFlashSale } from "@/hooks/queries/use-marketing";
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
import { formatDate, formatBirr } from "@/lib/format";

export function FlashSalesView() {
  const { data, isLoading } = useFlashSales();
  const del = useDeleteFlashSale();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Flash Sales"
        description="Time-boxed item discounts (admin-created sales are instantly approved)"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New flash sale
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Item</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Window</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium">{f.item_name ?? `#${f.item_id}`}</TableCell>
                    <TableCell>{f.price != null ? formatBirr(f.price) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-transparent bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">
                        {f.discount_type === "percent" ? `${f.discount}%` : f.discount}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDate(f.start_date)} → {formatDate(f.end_date)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={f.status ? "default" : "secondary"}>
                        {f.approval_status === "approved" ? (f.status ? "Live" : "Off") : f.approval_status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ConfirmDialog
                        title="Delete this flash sale?"
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(f.id)}
                        trigger={
                          <Button variant="ghost" size="icon" className="size-7 text-red-600">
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
                    No flash sales.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CreateFlashSaleDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function CreateFlashSaleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateFlashSale();
  const [itemId, setItemId] = useState("");
  const [discount, setDiscount] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");

  const valid = itemId.trim() && Number(itemId) > 0 && discount !== "" && Number(discount) > 0 && starts && ends;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ZapIcon className="size-4" /> New flash sale
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Item ID</Label>
            <Input type="number" value={itemId} onChange={(e) => setItemId(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Starts</Label>
              <Input type="date" value={starts} onChange={(e) => setStarts(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Ends</Label>
              <Input type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={create.isPending || !valid}
            onClick={async () => {
              await create.mutateAsync({
                item_id: Number(itemId),
                discount: Number(discount),
                discount_type: discountType,
                start_date: starts,
                end_date: ends
              });
              setItemId("");
              setDiscount("");
              setStarts("");
              setEnds("");
              onClose();
            }}>
            {create.isPending && <Loader2Icon className="size-4 animate-spin" />} Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
