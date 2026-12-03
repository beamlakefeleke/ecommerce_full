"use client";

import { useState } from "react";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useDocumentTypes, useModules, useUpsertDocumentType } from "@/hooks/queries/use-catalog";
import type { DocumentTypeRow } from "@/lib/api/endpoints/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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

export function DocumentTypesView() {
  const { data, isLoading } = useDocumentTypes();
  const [editing, setEditing] = useState<DocumentTypeRow | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Types"
        description="Required KYC documents per actor and module"
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon className="size-4" /> New document type
          </Button>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Flags</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).length ? (
                (data ?? []).map((d) => (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => setEditing(d)}>
                    <TableCell className="font-mono text-xs">{d.code}</TableCell>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {d.owner_type === "vendor" ? "Vendor" : "Driver"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {d.is_required && <Badge variant="outline">Required</Badge>}
                        {d.has_expiry && <Badge variant="outline">Expiry</Badge>}
                        {d.has_number && <Badge variant="outline">Numbered</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="size-7">
                        <PencilIcon className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                    No document types.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <DocumentTypeDialog
        row={editing}
        openOverride={open}
        onClose={() => {
          setEditing(null);
          setOpen(false);
        }}
      />
    </div>
  );
}

function DocumentTypeDialog({
  row,
  openOverride,
  onClose
}: {
  row: DocumentTypeRow | null;
  openOverride: boolean;
  onClose: () => void;
}) {
  const upsert = useUpsertDocumentType();
  const modules = useModules();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [owner, setOwner] = useState("vendor");
  const [moduleId, setModuleId] = useState("");
  const [required, setRequired] = useState(true);
  const [hasExpiry, setHasExpiry] = useState(false);
  const [hasNumber, setHasNumber] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = row ? String(row.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (row) {
      setCode(row.code);
      setName(row.name);
      setOwner(row.owner_type);
      setModuleId(row.module_id ? String(row.module_id) : "");
      setRequired(row.is_required);
      setHasExpiry(row.has_expiry);
      setHasNumber(row.has_number);
    } else {
      setCode("");
      setName("");
      setOwner("vendor");
      setModuleId("");
      setRequired(true);
      setHasExpiry(false);
      setHasNumber(false);
    }
  }

  return (
    <Dialog open={openOverride || !!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? "Edit document type" : "New document type"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="business_licence" />
            </div>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Business licence" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Owner</Label>
              <Select value={owner} onValueChange={setOwner}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vendor">Vendor</SelectItem>
                  <SelectItem value="delivery_man">Driver</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Module (optional)</Label>
              <Select value={moduleId || "none"} onValueChange={(v) => setModuleId(v === "none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="All modules" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All modules</SelectItem>
                  {(modules.data ?? []).map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="font-normal">Required</Label>
              <Switch checked={required} onCheckedChange={setRequired} />
            </div>
            <div className="flex items-center justify-between">
              <Label className="font-normal">Has expiry date</Label>
              <Switch checked={hasExpiry} onCheckedChange={setHasExpiry} />
            </div>
            <div className="flex items-center justify-between">
              <Label className="font-normal">Has document number</Label>
              <Switch checked={hasNumber} onCheckedChange={setHasNumber} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={upsert.isPending || !code.trim() || !name.trim()}
            onClick={async () => {
              await upsert.mutateAsync({
                ...(row ? { id: row.id } : {}),
                code: code.trim().toLowerCase(),
                name: name.trim(),
                owner_type: owner,
                ...(moduleId ? { module_id: Number(moduleId) } : {}),
                is_required: required,
                has_expiry: hasExpiry,
                has_number: hasNumber
              });
              onClose();
            }}>
            {upsert.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
