"use client";

import { useState } from "react";
import { GiftIcon, Loader2Icon, PlusIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useWalletBonuses, useUpsertWalletBonus } from "@/hooks/queries/use-marketing";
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
import { formatBirr, formatDate } from "@/lib/format";

export function WalletBonusesView() {
  const { data, isLoading } = useWalletBonuses();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallet Bonuses"
        description="Bonuses customers earn when topping up their wallet"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New bonus
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Bonus</TableHead>
                <TableHead>Min top-up</TableHead>
                <TableHead>Max bonus</TableHead>
                <TableHead>Window</TableHead>
                <TableHead>Status</TableHead>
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
                (data ?? []).map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">{b.title ?? "—"}</TableCell>
                    <TableCell><Badge variant="secondary">{b.bonus_type}</Badge></TableCell>
                    <TableCell>{formatBirr(b.bonus_amount)}</TableCell>
                    <TableCell>{formatBirr(b.minimum_add_amount)}</TableCell>
                    <TableCell>{formatBirr(b.maximum_bonus_amount)}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {b.start_date ? formatDate(b.start_date) : "—"} → {b.end_date ? formatDate(b.end_date) : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={b.status ? "default" : "secondary"}>
                        {b.status ? "Active" : "Off"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground h-24 text-center">
                    No wallet bonuses.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CreateBonusDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function CreateBonusDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const upsert = useUpsertWalletBonus();
  const [title, setTitle] = useState("");
  const [bonusType, setBonusType] = useState("add_fund");
  const [bonusAmount, setBonusAmount] = useState("");
  const [minAdd, setMinAdd] = useState("0");
  const [maxBonus, setMaxBonus] = useState("0");

  const valid = bonusAmount !== "" && Number(bonusAmount) > 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GiftIcon className="size-4" /> New wallet bonus
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Top up 1000 get 100" />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={bonusType} onValueChange={setBonusType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="add_fund">Add fund</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Bonus</Label>
              <Input type="number" value={bonusAmount} onChange={(e) => setBonusAmount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Min top-up</Label>
              <Input type="number" value={minAdd} onChange={(e) => setMinAdd(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max bonus</Label>
              <Input type="number" value={maxBonus} onChange={(e) => setMaxBonus(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !valid}
            onClick={async () => {
              await upsert.mutateAsync({
                title: title.trim() || null,
                bonus_type: bonusType,
                bonus_amount: Number(bonusAmount),
                minimum_add_amount: Number(minAdd) || 0,
                maximum_bonus_amount: Number(maxBonus) || 0
              });
              setTitle("");
              setBonusAmount("");
              onClose();
            }}>
            {upsert.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
