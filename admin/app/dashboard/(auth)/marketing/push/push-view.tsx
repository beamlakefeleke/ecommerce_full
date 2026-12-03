"use client";

import { useState } from "react";
import { Loader2Icon, SendIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useSendPush } from "@/hooks/queries/use-marketing";
import { useModules, useZones } from "@/hooks/queries/use-catalog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";

export function PushView() {
  const send = useSendPush();
  const zones = useZones();
  const modules = useModules();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [zoneId, setZoneId] = useState("");

  const valid = title.trim() && description.trim();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Push Broadcast"
        description="Send a push notification to all opted-in customers (FCM)"
      />

      <div className="grid max-w-2xl gap-4">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Weekend sale!"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Up to 40% off electronics this weekend only."
                rows={3}
                maxLength={500}
              />
            </div>
            <div className="space-y-2">
              <Label>Zone (optional)</Label>
              <Select value={zoneId || "none"} onValueChange={(v) => setZoneId(v === "none" ? "" : v)}>
                <SelectTrigger className="sm:w-56">
                  <SelectValue placeholder="All zones" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All zones</SelectItem>
                  {(zones.data ?? []).map((z) => (
                    <SelectItem key={z.id} value={String(z.id)}>{z.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <ConfirmDialog
              title="Send this broadcast?"
              description="It is pushed to every opted-in customer with a registered device, and stored in their notification feed."
              confirmLabel="Send now"
              onConfirm={async () => {
                await send.mutateAsync({
                  title: title.trim(),
                  description: description.trim(),
                  ...(zoneId ? { zone_id: Number(zoneId) } : {})
                });
                setTitle("");
                setDescription("");
                setZoneId("");
              }}
              trigger={
                <Button disabled={send.isPending || !valid}>
                  {send.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
                  Send broadcast
                </Button>
              }
            />
          </CardContent>
        </Card>

        <p className="text-muted-foreground text-xs">
          {`Delivery uses Firebase (FCM); the backend logs a fallback when unconfigured.
          ${modules.data ? `${modules.data.length} modules active.` : ""}`}
        </p>
      </div>
    </div>
  );
}
