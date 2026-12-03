"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, Trash2Icon, PencilIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  useAppVersions,
  useBusinessSettings,
  useCreateOrderReason,
  useDeleteOrderReason,
  useHtmlPages,
  useOrderReasons,
  useSetBusinessSetting,
  useUpdateAppVersion,
  useUpsertPage
} from "@/hooks/queries/use-settings";
import type { BusinessSetting, OrderReason, AppVersion, HtmlPage } from "@/lib/api/endpoints/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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

export function SettingsView() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Platform configuration, HTML pages, reasons and app versions" />
      <Tabs defaultValue="business">
        <TabsList className="flex-wrap">
          <TabsTrigger value="business">Business</TabsTrigger>
          <TabsTrigger value="pages">HTML Pages</TabsTrigger>
          <TabsTrigger value="reasons">Order Reasons</TabsTrigger>
          <TabsTrigger value="versions">App Versions</TabsTrigger>
        </TabsList>
        <TabsContent value="business" className="mt-4"><BusinessTab /></TabsContent>
        <TabsContent value="pages" className="mt-4"><PagesTab /></TabsContent>
        <TabsContent value="reasons" className="mt-4"><ReasonsTab /></TabsContent>
        <TabsContent value="versions" className="mt-4"><VersionsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

// ---- business settings ----

function BusinessTab() {
  const { data, isLoading } = useBusinessSettings();
  const set = useSetBusinessSetting();
  const [editing, setEditing] = useState<BusinessSetting | null>(null);
  const [editValue, setEditValue] = useState("");

  function openEdit(s: BusinessSetting) {
    setEditing(s);
    setEditValue(typeof s.value === "object" ? JSON.stringify(s.value, null, 2) : String(s.value ?? ""));
  }

  function parseValue(raw: string): unknown {
    try { return JSON.parse(raw); } catch { return raw; }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Key</TableHead>
                <TableHead>Group</TableHead>
                <TableHead>Value</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).map((s) => (
                <TableRow key={s.key} className="cursor-pointer" onClick={() => openEdit(s)}>
                  <TableCell className="font-mono text-xs font-medium">{s.key}</TableCell>
                  <TableCell className="text-muted-foreground">{s.group ?? "—"}</TableCell>
                  <TableCell className="max-w-xs truncate text-sm">
                    {typeof s.value === "boolean"
                      ? <Badge variant={s.value ? "default" : "secondary"}>{String(s.value)}</Badge>
                      : String(s.value ?? "—").slice(0, 60)}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="size-7">
                      <PencilIcon className="size-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit: {editing?.key}</DialogTitle>
          </DialogHeader>
          {editing?.description && (
            <p className="text-muted-foreground text-xs">{editing.description}</p>
          )}
          {typeof editing?.value === "boolean" ? (
            <div className="flex items-center justify-between">
              <Label>Value</Label>
              <Switch checked={editValue === "true"} onCheckedChange={(v) => setEditValue(String(v))} />
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Value</Label>
              <Textarea value={editValue} onChange={(e) => setEditValue(e.target.value)} rows={4} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={set.isPending}
              onClick={async () => {
                if (!editing) return;
                await set.mutateAsync({ key: editing.key, value: parseValue(editValue), group: editing.group ?? undefined });
                setEditing(null);
              }}>
              {set.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---- html pages ----

function PagesTab() {
  const { data, isLoading } = useHtmlPages();
  const upsert = useUpsertPage();
  const [editing, setEditing] = useState<HtmlPage | null>(null);
  const [pageKey, setPageKey] = useState("");
  const [locale, setLocale] = useState("en");
  const [content, setContent] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  function openEdit(p: HtmlPage) {
    setEditing(p);
    setPageKey(p.key);
    setLocale(p.locale);
    setContent(p.content);
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => { setEditing(null); setPageKey(""); setLocale("en"); setContent(""); setCreateOpen(true); }}>
          <PlusIcon className="size-4" /> New page
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(data ?? []).map((p) => (
            <Card key={`${p.key}-${p.locale}`} className="cursor-pointer hover:border-primary/50" onClick={() => openEdit(p)}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{p.key}</CardTitle>
                <CardDescription className="text-xs">{p.locale.toUpperCase()}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground line-clamp-2 text-xs">
                  {p.content.replace(/<[^>]+>/g, " ").trim().slice(0, 100)}…
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen || !!editing} onOpenChange={(o) => { if (!o) { setEditing(null); setCreateOpen(false); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit — ${editing.key} (${editing.locale})` : "New HTML page"}</DialogTitle>
          </DialogHeader>
          {!editing && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Key (e.g. privacy_policy)</Label>
                <Input value={pageKey} onChange={(e) => setPageKey(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Locale</Label>
                <Select value={locale} onValueChange={setLocale}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="am">Amharic</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label>HTML content</Label>
            <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={12} className="font-mono text-xs" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditing(null); setCreateOpen(false); }}>Cancel</Button>
            <Button
              disabled={upsert.isPending || !content.trim() || (!editing && !pageKey.trim())}
              onClick={async () => {
                await upsert.mutateAsync({
                  key: editing ? editing.key : pageKey.trim(),
                  locale: editing ? editing.locale : locale,
                  content: content.trim()
                });
                setEditing(null);
                setCreateOpen(false);
              }}>
              {upsert.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---- order reasons ----

function ReasonsTab() {
  const { data, isLoading } = useOrderReasons();
  const create = useCreateOrderReason();
  const del = useDeleteOrderReason();
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState("cancellation");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add reason</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason text"
              className="flex-1"
            />
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cancellation">Cancellation</SelectItem>
                <SelectItem value="refund">Refund</SelectItem>
              </SelectContent>
            </Select>
            <Button
              disabled={create.isPending || !reason.trim()}
              onClick={async () => {
                await create.mutateAsync({ reason: reason.trim(), kind });
                setReason("");
              }}>
              {create.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
              Add
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Reason</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).map((r: OrderReason) => (
                <TableRow key={r.id}>
                  <TableCell>{r.reason}</TableCell>
                  <TableCell><Badge variant="secondary">{r.kind}</Badge></TableCell>
                  <TableCell>
                    <Badge variant={r.status ? "default" : "secondary"}>
                      {r.status ? "Active" : "Off"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <ConfirmDialog
                      title="Delete this reason?"
                      confirmLabel="Delete"
                      variant="destructive"
                      onConfirm={() => del.mutateAsync(r.id)}
                      trigger={
                        <Button variant="ghost" size="icon" className="size-7 text-red-600">
                          <Trash2Icon className="size-3.5" />
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ---- app versions ----

function VersionsTab() {
  const { data, isLoading } = useAppVersions();
  const update = useUpdateAppVersion();
  const [editing, setEditing] = useState<AppVersion | null>(null);
  const [minVer, setMinVer] = useState("");
  const [latestVer, setLatestVer] = useState("");
  const [force, setForce] = useState(false);
  const [url, setUrl] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = editing ? String(editing.id) : null;
  if (key && loaded !== key) {
    setLoaded(key);
    setMinVer(editing?.minimum_version ?? "");
    setLatestVer(editing?.latest_version ?? "");
    setForce(editing?.force_update ?? false);
    setUrl(editing?.download_url ?? "");
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Force update requires customers to update before they can use the app.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32" />)
        ) : (data ?? []).map((v: AppVersion) => (
          <Card key={v.id} className="cursor-pointer hover:border-primary/50" onClick={() => setEditing(v)}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-sm">
                <span>{v.app} / {v.platform}</span>
                <Badge variant={v.force_update ? "destructive" : "secondary"}>
                  {v.force_update ? "Force update" : "Optional"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs space-y-1">
              <p>Min: <span className="font-mono">{v.minimum_version ?? "—"}</span></p>
              <p>Latest: <span className="font-mono">{v.latest_version ?? "—"}</span></p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing?.app} / {editing?.platform}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Minimum version</Label>
              <Input value={minVer} onChange={(e) => setMinVer(e.target.value)} placeholder="1.0.0" />
            </div>
            <div className="space-y-2">
              <Label>Latest version</Label>
              <Input value={latestVer} onChange={(e) => setLatestVer(e.target.value)} placeholder="2.0.0" />
            </div>
            <div className="space-y-2">
              <Label>Download URL</Label>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://play.google.com/…" />
            </div>
            <div className="flex items-center justify-between">
              <Label className="font-normal">Force update</Label>
              <Switch checked={force} onCheckedChange={setForce} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={update.isPending}
              onClick={async () => {
                if (!editing) return;
                await update.mutateAsync({
                  id: editing.id,
                  minimum_version: minVer || undefined,
                  latest_version: latestVer || undefined,
                  force_update: force,
                  download_url: url || undefined
                });
                setEditing(null);
              }}>
              {update.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
