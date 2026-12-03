"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, Loader2Icon, FileIcon, DownloadIcon, CheckCircle2Icon, XCircleIcon, InfoIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ApprovalStatusBadge, SubjectTypeBadge } from "@/components/shared/approval-status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatBirr, formatDate, formatDateTime } from "@/lib/format";
import {
  useApprovalDetail,
  useApprove,
  useReject,
  useRequestInfo
} from "@/hooks/queries/use-approvals";
import type { ApprovalDocument } from "@/lib/api/endpoints/approvals";

const BACKEND_ORIGIN = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:3000";

/** Absolute URL for a backend-signed private document link. */
function absolute(url: string): string {
  if (url.startsWith("http")) return url;
  return BACKEND_ORIGIN + url;
}

function isImage(url: string): boolean {
  return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
}

export function ApprovalDetail({ id }: { id: number }) {
  const { data, isLoading, isError } = useApprovalDetail(id);
  const [note, setNote] = useState("");
  const [viewing, setViewing] = useState<{ type: string; url: string } | null>(null);

  const approve = useApprove(id);
  const reject = useReject(id);
  const requestInfo = useRequestInfo(id);

  const decidable =
    data?.status === "pending" || data?.status === "more_info_requested";

  if (isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            Request not found or failed to load.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  const subject = data.subject;

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={`Approval #${data.id}`}
        description={`Submitted ${formatDateTime(data.submitted_at)}`}
        actions={
          <div className="flex items-center gap-2">
            <SubjectTypeBadge type={data.subject_type} />
            <ApprovalStatusBadge status={data.status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Subject summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Subject</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {subject ? (
                <>
                  <Row label="Name" value={subject.name ?? subject.title ?? subject.owner ?? "—"} />
                  {subject.owner && <Row label="Owner" value={subject.owner} />}
                  {subject.phone && <Row label="Phone" value={subject.phone} />}
                  {subject.email && <Row label="Email" value={subject.email} />}
                  {subject.price != null && <Row label="Price" value={formatBirr(subject.price)} />}
                  {subject.total_amount != null && (
                    <Row label="Ad amount" value={formatBirr(subject.total_amount)} />
                  )}
                  {subject.payment_status && <Row label="Payment" value={subject.payment_status} />}
                  {subject.start_date && <Row label="Starts" value={formatDate(subject.start_date)} />}
                  {subject.end_date && <Row label="Ends" value={formatDate(subject.end_date)} />}
                </>
              ) : (
                <p className="text-muted-foreground">Subject data unavailable.</p>
              )}
            </CardContent>
          </Card>

          {/* KYC documents */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Documents</CardTitle>
            </CardHeader>
            <CardContent>
              {data.documents.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.documents.map((doc, i) => (
                    <DocumentCard key={i} doc={doc} onOpen={(url) => setViewing({ type: doc.type, url })} />
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No documents attached to this request type.
                </p>
              )}
            </CardContent>
          </Card>

          {/* History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">History</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.history.length ? (
                data.history.map((h, i) => (
                  <div key={i} className="text-sm">
                    <p className="font-medium capitalize">{h.action.replace(/_/g, " ")}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(h.created_at)}{h.by ? ` · by ${h.by}` : ""}
                    </p>
                    {h.note && <p className="text-muted-foreground text-xs italic">{h.note}</p>}
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground text-sm">No decisions recorded yet.</p>
              )}
              {data.decision_reason && (
                <p className="text-sm">
                  <span className="text-muted-foreground">Reason: </span>
                  {data.decision_reason}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Decision panel */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Decision</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {decidable ? (
              <>
                <Textarea
                  placeholder="Note / reason (sent to the applicant)…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                />
                <ConfirmDialog
                  title="Approve this request?"
                  description="The subject is activated immediately (store goes live, driver can go online, product is published, ad enters its window)."
                  confirmLabel="Approve"
                  onConfirm={() => approve.mutateAsync(note || undefined)}
                  trigger={
                    <Button className="w-full" disabled={approve.isPending}>
                      {approve.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <CheckCircle2Icon className="size-4" />}
                      Approve
                    </Button>
                  }
                />
                <ConfirmDialog
                  title="Reject this request?"
                  description="The applicant is notified with the reason and can fix and resubmit."
                  confirmLabel="Reject"
                  variant="destructive"
                  onConfirm={() => reject.mutateAsync(note.trim() || "Rejected by admin")}
                  trigger={
                    <Button variant="destructive" className="w-full" disabled={reject.isPending}>
                      {reject.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <XCircleIcon className="size-4" />}
                      Reject
                    </Button>
                  }
                />
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={!note.trim() || requestInfo.isPending}
                  onClick={() => requestInfo.mutate(note.trim())}>
                  {requestInfo.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <InfoIcon className="size-4" />}
                  Request more info
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                This request has already been decided.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Document viewer */}
      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing?.type ?? "Document"}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh]">
            {viewing &&
              (isImage(viewing.url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={absolute(viewing.url)}
                  alt={viewing.type}
                  className="mx-auto max-h-[65vh] rounded-md object-contain"
                />
              ) : (
                <iframe
                  src={absolute(viewing.url)}
                  title={viewing.type}
                  className="h-[65vh] w-full rounded-md border"
                />
              ))}
          </ScrollArea>
          {viewing && (
            <Button variant="outline" size="sm" asChild className="ml-auto">
              <a href={absolute(viewing.url)} download target="_blank" rel="noopener noreferrer">
                <DownloadIcon className="size-4" /> Download
              </a>
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DocumentCard({ doc, onOpen }: { doc: ApprovalDocument; onOpen: (url: string) => void }) {
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium">
          <FileIcon className="text-muted-foreground size-4" /> {doc.type}
        </span>
        <ApprovalStatusBadge status={doc.status as never} />
      </div>
      {doc.expires_at && (
        <p className="text-muted-foreground text-xs">Expires {formatDate(doc.expires_at)}</p>
      )}
      <div className="flex flex-wrap gap-1">
        {doc.files.map((file, i) => (
          <Button key={i} variant="outline" size="sm" onClick={() => onOpen(file)}>
            View file {i + 1}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function BackLink() {
  return (
    <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit">
      <Link href="/dashboard/approvals">
        <ArrowLeftIcon className="size-4" /> Back to approvals
      </Link>
    </Button>
  );
}
