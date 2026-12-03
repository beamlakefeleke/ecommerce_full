"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, Loader2Icon, LockIcon, SendIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { useTicketDetail, useReplyTicket, useSetTicketStatus } from "@/hooks/queries/use-marketing";

const STATUS_OPTIONS = ["open", "waiting_reply", "resolved", "closed"];

export function TicketDetail({ id }: { id: number }) {
  const { data, isLoading, isError } = useTicketDetail(id);
  const reply = useReplyTicket(id);
  const setStatus = useSetTicketStatus(id);

  const [message, setMessage] = useState("");
  const [internal, setInternal] = useState(false);

  if (isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">Ticket not found.</CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={data.subject}
        description={`${data.ticket_number ?? `#${data.id}`} · ${data.type}`}
        actions={
          <Select
            value={data.status}
            onValueChange={(v) => setStatus.mutate(v)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Conversation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-lg border p-3 ${
                  m.sender_type === "admin" ? "ml-auto bg-primary/5" : ""
                }`}>
                <div className="mb-1 flex items-center gap-2 text-xs">
                  <Badge variant="secondary">{m.sender_type.replace(/_/g, " ")}</Badge>
                  <span className="text-muted-foreground">{formatDateTime(m.created_at)}</span>
                  {m.is_internal && (
                    <Badge variant="outline" className="gap-1">
                      <LockIcon className="size-3" /> internal
                    </Badge>
                  )}
                </div>
                <p className="text-sm">{m.message}</p>
              </div>
            ))}

            <div className="space-y-3 border-t pt-4">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a reply…"
                rows={3}
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Switch checked={internal} onCheckedChange={setInternal} id="internal" />
                  <Label htmlFor="internal" className="text-sm font-normal">
                    Internal note (not shown to the requester)
                  </Label>
                </div>
                <Button
                  size="sm"
                  disabled={reply.isPending || !message.trim()}
                  onClick={async () => {
                    await reply.mutateAsync({ message: message.trim(), isInternal: internal });
                    setMessage("");
                    setInternal(false);
                  }}>
                  {reply.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
                  Send
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Type" value={data.type} />
            <Row label="Priority" value={<Badge variant="outline">{data.priority}</Badge>} />
            <Row
              label="Status"
              value={<Badge variant="secondary">{data.status.replace(/_/g, " ")}</Badge>}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium capitalize">{value}</span>
    </div>
  );
}

function BackLink() {
  return (
    <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit">
      <Link href="/dashboard/support">
        <ArrowLeftIcon className="size-4" /> Back to tickets
      </Link>
    </Button>
  );
}
