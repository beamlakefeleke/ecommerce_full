"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { BanIcon, CheckCircle2Icon, WalletIcon, StarIcon, SearchIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Can } from "@/components/auth/can";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PERMISSIONS } from "@/lib/permissions";
import { formatBirr, formatDateTime, formatNumber } from "@/lib/format";
import {
  useAdjustLoyalty,
  useAdjustWallet,
  useCustomers,
  useSetCustomerStatus
} from "@/hooks/queries/use-users";
import type { CustomerRow } from "@/lib/api/endpoints/users";

const PAGE_SIZE = 20;

export function CustomersView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const { data, isLoading, isFetching } = useCustomers({
    offset: page,
    search: search.trim() || undefined
  });

  const columns = useMemo<ColumnDef<CustomerRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "Name",
        cell: ({ row }) =>
          [row.original.f_name, row.original.l_name].filter(Boolean).join(" ") || "—"
      },
      { header: "Phone", cell: ({ row }) => row.original.phone },
      {
        header: "Wallet",
        cell: ({ row }) => formatBirr(row.original.wallet_balance)
      },
      {
        header: "Loyalty",
        cell: ({ row }) => formatNumber(row.original.loyalty_point)
      },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status ? "default" : "destructive"}>
            {row.original.status ? "Active" : "Blocked"}
          </Badge>
        )
      },
      {
        header: "Joined",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) => <CustomerActions customer={row.original} />
      }
    ],
    []
  );

  const blocked = (data?.data ?? []).filter((c) => !c.status).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Customers" description="Everyone who buys on the marketplace" />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Customers on this page"
          value={formatNumber(data?.data.length)}
          loading={isLoading}
        />
        <StatCard
          label="Blocked (this page)"
          value={formatNumber(blocked)}
          loading={isLoading}
        />
      </div>

      <div className="relative sm:max-w-xs">
        <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          className="pl-9"
          placeholder="Search name, phone, email…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No customers found."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}

function CustomerActions({ customer }: { customer: CustomerRow }) {
  const [walletOpen, setWalletOpen] = useState(false);
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const setStatus = useSetCustomerStatus();
  const adjustWallet = useAdjustWallet();
  const adjustLoyalty = useAdjustLoyalty();

  return (
    <div className="flex items-center gap-1">
      <Can permission={PERMISSIONS.CUSTOMER_MANAGE}>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          title="Adjust wallet"
          onClick={() => setWalletOpen(true)}>
          <WalletIcon className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          title="Adjust loyalty points"
          onClick={() => setLoyaltyOpen(true)}>
          <StarIcon className="size-3.5" />
        </Button>
        <ConfirmDialog
          title={customer.status ? `Block ${customer.f_name ?? "this customer"}?` : "Unblock this customer?"}
          description={customer.status
            ? "They will not be able to place orders until unblocked."
            : "They can order again."}
          confirmLabel={customer.status ? "Block" : "Unblock"}
          variant={customer.status ? "destructive" : "default"}
          onConfirm={() => setStatus.mutateAsync({ id: customer.id, active: !customer.status })}
          trigger={
            <Button variant="ghost" size="icon" className="size-7" title="Block / unblock">
              {customer.status ? (
                <BanIcon className="size-3.5 text-red-500" />
              ) : (
                <CheckCircle2Icon className="size-3.5 text-emerald-500" />
              )}
            </Button>
          }
        />
      </Can>

      <AdjustDialog
        open={walletOpen}
        onOpenChange={setWalletOpen}
        title="Adjust wallet"
        description={`Current balance: ${formatBirr(customer.wallet_balance)}`}
        label="Amount (ETB, negative to debit)"
        mutate={(amount, reason) => adjustWallet.mutateAsync({ id: customer.id, amount, reason })}
      />
      <AdjustDialog
        open={loyaltyOpen}
        onOpenChange={setLoyaltyOpen}
        title="Adjust loyalty points"
        description={`Current points: ${formatNumber(customer.loyalty_point)}`}
        label="Points (negative to deduct)"
        mutate={(points, reason) => adjustLoyalty.mutateAsync({ id: customer.id, points, reason })}
      />
    </div>
  );
}

function AdjustDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  mutate
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  label: string;
  mutate: (amount: number, reason: string) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const valid = amount !== "" && Number(amount) !== 0 && reason.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">{description}</p>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>{label}</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Reason (required, audited)</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this adjustment?" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!valid || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await mutate(Number(amount), reason.trim());
                setAmount("");
                setReason("");
                onOpenChange(false);
              } finally {
                setBusy(false);
              }
            }}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
