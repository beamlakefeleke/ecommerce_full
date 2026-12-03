"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { HandCoinsIcon, Loader2Icon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBirr } from "@/lib/format";
import { useCollectCash } from "@/hooks/queries/use-finance";
import { useDrivers } from "@/hooks/queries/use-users";
import type { DriverRow } from "@/lib/api/endpoints/users";

const PAGE_SIZE = 20;

export function CashCollectionView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("approved");
  const { data, isLoading, isFetching } = useDrivers({
    offset: page,
    status: status === "all" ? undefined : status
  });

  const [collecting, setCollecting] = useState<DriverRow | null>(null);

  const totalCash = (data?.data ?? []).reduce((s, d) => s + d.cash_in_hand, 0);

  const columns = useMemo<ColumnDef<DriverRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "Driver",
        cell: ({ row }) =>
          [row.original.f_name, row.original.l_name].filter(Boolean).join(" ") || "—"
      },
      { header: "Phone", cell: ({ row }) => row.original.phone },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "approved" ? "default" : "destructive"}>
            {row.original.status}
          </Badge>
        )
      },
      {
        header: "Cash in hand",
        cell: ({ row }) => (
          <span className={row.original.cash_in_hand > 0 ? "font-semibold text-amber-600" : "text-muted-foreground"}>
            {formatBirr(row.original.cash_in_hand)}
          </span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            disabled={row.original.cash_in_hand <= 0}
            onClick={() => setCollecting(row.original)}>
            Collect
          </Button>
        )
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cash Collection"
        description="Collect COD cash drivers hand over. Drivers over the limit stop receiving COD orders."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Total cash in hand (this page)"
          value={formatBirr(totalCash)}
          icon={HandCoinsIcon}
          loading={isLoading}
        />
        <StatCard
          label="Drivers with cash"
          value={(data?.data ?? []).filter((d) => d.cash_in_hand > 0).length}
          loading={isLoading}
        />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No drivers."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />

      <CollectDialog driver={collecting} onClose={() => setCollecting(null)} />
    </div>
  );
}

function CollectDialog({ driver, onClose }: { driver: DriverRow | null; onClose: () => void }) {
  const collect = useCollectCash();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");

  const valid = amount !== "" && Number(amount) > 0 && Number(amount) <= (driver?.cash_in_hand ?? 0);

  return (
    <Dialog open={!!driver} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Collect from {[driver?.f_name, driver?.l_name].filter(Boolean).join(" ")}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          Cash in hand: {formatBirr(driver?.cash_in_hand ?? 0)}
        </p>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Amount (ETB)</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Method</Label>
            <Input value={method} onChange={(e) => setMethod(e.target.value)} placeholder="cash / bank / telebirr" />
          </div>
          <div className="space-y-2">
            <Label>Reference (optional)</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Receipt number" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!valid || collect.isPending}
            onClick={async () => {
              if (!driver) return;
              await collect.mutateAsync({
                driverId: driver.id,
                amount: Number(amount),
                method: method || "cash",
                reference: reference || undefined
              });
              setAmount("");
              setReference("");
              onClose();
            }}>
            {collect.isPending && <Loader2Icon className="size-4 animate-spin" />} Collect
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
