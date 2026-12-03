"use client";

import { useState } from "react";
import { CalendarRangeIcon, CheckCircle2Icon, Loader2Icon, PlusIcon, XCircleIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useCampaigns, useCreateCampaign, useDecideCampaignStore } from "@/hooks/queries/use-marketing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDate } from "@/lib/format";

export function CampaignsView() {
  const { data, isLoading } = useCampaigns();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description="Promotional campaigns vendors can join (with your approval)"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New campaign
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : (data ?? []).length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {(data ?? []).map((c) => {
            const pending = c.stores.filter((s) => s.status === "pending");
            const joined = c.stores.filter((s) => s.status === "approved");
            return (
              <Card key={c.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2">
                      <CalendarRangeIcon className="text-muted-foreground size-4" />
                      {c.title}
                    </span>
                    <Badge variant={c.status ? "default" : "secondary"}>
                      {c.status ? "Active" : "Off"}
                    </Badge>
                  </CardTitle>
                  <p className="text-muted-foreground text-xs">
                    {formatDate(c.available_date_starts)} → {formatDate(c.available_date_ends)}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pending.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Join requests ({pending.length})</p>
                      {pending.map((s) => (
                        <JoinRequest key={s.store_id} campaignId={c.id} storeId={s.store_id} name={s.store_name ?? `#${s.store_id}`} />
                      ))}
                    </div>
                  )}
                  {joined.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {joined.map((s) => (
                        <Badge key={s.store_id} variant="secondary">{s.store_name ?? `#${s.store_id}`}</Badge>
                      ))}
                    </div>
                  )}
                  {c.stores.length === 0 && (
                    <p className="text-muted-foreground text-xs">No stores joined yet.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-center text-sm">
            No campaigns yet.
          </CardContent>
        </Card>
      )}

      <CreateCampaignDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function JoinRequest({ campaignId, storeId, name }: { campaignId: number; storeId: number; name: string }) {
  const decide = useDecideCampaignStore();
  return (
    <div className="flex items-center justify-between rounded-md border p-2">
      <span className="text-sm">{name}</span>
      <div className="flex gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="size-7 text-emerald-600"
          title="Approve join"
          disabled={decide.isPending}
          onClick={() => decide.mutate({ campaignId, storeId, approve: true })}>
          <CheckCircle2Icon className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7 text-red-600"
          title="Reject join"
          disabled={decide.isPending}
          onClick={() => decide.mutate({ campaignId, storeId, approve: false })}>
          <XCircleIcon className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function CreateCampaignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateCampaign();
  const [title, setTitle] = useState("");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");

  const valid = title.trim() && starts && ends;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New campaign</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ramadan deals" />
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
              await create.mutateAsync({ title: title.trim(), available_date_starts: starts, available_date_ends: ends });
              setTitle("");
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
