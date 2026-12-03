"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";

import { Can } from "@/components/auth/can";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/lib/permissions";
import {
  useAssignDriver,
  useOverrideOrderStatus,
  useRefundOrder
} from "@/hooks/queries/use-orders";
import type { OrderWire } from "@/lib/api/endpoints/orders";

const OVERRIDE_STATUSES = [
  "confirmed",
  "processing",
  "handover",
  "picked_up",
  "delivered",
  "canceled"
];

export function OrderActions({ order }: { order: OrderWire }) {
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [driverId, setDriverId] = useState("");

  const override = useOverrideOrderStatus(order.id);
  const assign = useAssignDriver(order.id);
  const refund = useRefundOrder(order.id);

  const refundPending = order.order_status === "refund_requested";
  const canAssign = !order.delivery_man_id && order.order_status !== "delivered";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Actions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Status override */}
        <Can permission={PERMISSIONS.ORDER_MANAGE}>
          <div className="space-y-2">
            <Label>Override status</Label>
            <div className="flex gap-2">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {OVERRIDE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">
                      {s.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ConfirmDialog
                title="Override order status?"
                description={`This will move order #${order.id} to "${status.replace(/_/g, " ")}" and notify the parties.`}
                confirmLabel="Update"
                onConfirm={() => override.mutateAsync({ status, note: note || undefined })}
                trigger={
                  <Button disabled={!status || override.isPending}>
                    {override.isPending && <Loader2Icon className="size-4 animate-spin" />}
                    Apply
                  </Button>
                }
              />
            </div>
            <Textarea
              placeholder="Optional note (shown in the timeline)…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </div>
        </Can>

        {/* Manual driver assignment */}
        {canAssign && (
          <Can permission={PERMISSIONS.ORDER_ASSIGN_DRIVER}>
            <div className="space-y-2">
              <Label>Assign driver (manual fallback)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder="Driver ID"
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                />
                <Button
                  variant="secondary"
                  disabled={!driverId || assign.isPending}
                  onClick={() => assign.mutate(Number(driverId))}>
                  {assign.isPending && <Loader2Icon className="size-4 animate-spin" />}
                  Assign
                </Button>
              </div>
            </div>
          </Can>
        )}

        {/* Refund decision */}
        {refundPending && (
          <Can permission={PERMISSIONS.ORDER_REFUND}>
            <div className="space-y-2">
              <Label>Refund request</Label>
              <div className="flex gap-2">
                <ConfirmDialog
                  title="Approve refund?"
                  description="The order amount will be credited to the customer's wallet."
                  confirmLabel="Approve refund"
                  onConfirm={() => refund.mutateAsync({ approve: true })}
                  trigger={
                    <Button className="flex-1" disabled={refund.isPending}>
                      Approve
                    </Button>
                  }
                />
                <ConfirmDialog
                  title="Reject refund?"
                  description="The order returns to delivered and no money moves."
                  confirmLabel="Reject refund"
                  variant="destructive"
                  onConfirm={() => refund.mutateAsync({ approve: false })}
                  trigger={
                    <Button variant="outline" className="flex-1" disabled={refund.isPending}>
                      Reject
                    </Button>
                  }
                />
              </div>
            </div>
          </Can>
        )}
      </CardContent>
    </Card>
  );
}
