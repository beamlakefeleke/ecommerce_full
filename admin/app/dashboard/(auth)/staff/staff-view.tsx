"use client";

import { useState } from "react";
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Can } from "@/components/auth/can";
import {
  useCreateRole,
  useCreateStaff,
  useDeleteRole,
  useDeleteStaff,
  usePermissionCatalogue,
  useRoles,
  useStaffList,
  useUpdateRole,
  useUpdateStaff
} from "@/hooks/queries/use-staff";
import { PERMISSIONS } from "@/lib/permissions";
import type { RoleRow, StaffRow } from "@/lib/api/endpoints/staff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export function StaffView() {
  return (
    <div className="space-y-6">
      <PageHeader title="Staff & Roles" description="Admin team members and their permission sets" />
      <Tabs defaultValue="staff">
        <TabsList>
          <TabsTrigger value="staff">Staff</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
        </TabsList>
        <TabsContent value="staff" className="mt-4">
          <Can permission={PERMISSIONS.STAFF_MANAGE}>
            <StaffTab />
          </Can>
        </TabsContent>
        <TabsContent value="roles" className="mt-4">
          <Can permission={PERMISSIONS.ROLE_MANAGE}>
            <RolesTab />
          </Can>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---- staff tab ----

function StaffTab() {
  const { data, isLoading } = useStaffList();
  const roles = useRoles();
  const del = useDeleteStaff();
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <PlusIcon className="size-4" /> Add staff
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5}><Skeleton className="h-5 w-full" /></TableCell>
                  </TableRow>
                ))
              ) : (data ?? []).map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => setEditing(s)}>
                  <TableCell className="font-medium">
                    {[s.f_name, s.l_name].filter(Boolean).join(" ") || "—"}
                    {s.is_super_admin && <Badge className="ml-2" variant="secondary">Super</Badge>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{s.email}</TableCell>
                  <TableCell>{s.role?.name ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant={s.status ? "default" : "secondary"}>
                      {s.status ? "Active" : "Off"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {!s.is_super_admin && (
                      <ConfirmDialog
                        title="Remove this staff member?"
                        description="They lose all access immediately."
                        confirmLabel="Remove"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(s.id)}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-red-600"
                            onClick={(e) => e.stopPropagation()}>
                            <Trash2Icon className="size-3.5" />
                          </Button>
                        }
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <StaffDialog
        staff={editing}
        roles={roles.data ?? []}
        openOverride={createOpen}
        onClose={() => { setEditing(null); setCreateOpen(false); }}
      />
    </div>
  );
}

function StaffDialog({
  staff,
  roles,
  openOverride,
  onClose
}: {
  staff: StaffRow | null;
  roles: RoleRow[];
  openOverride: boolean;
  onClose: () => void;
}) {
  const create = useCreateStaff();
  const update = useUpdateStaff();
  const isNew = !staff;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState(true);
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = staff ? String(staff.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (staff) {
      setFirstName(staff.f_name ?? "");
      setLastName(staff.l_name ?? "");
      setEmail(staff.email);
      setPhone(staff.phone ?? "");
      setRoleId(staff.role?.id ? String(staff.role.id) : "");
      setStatus(staff.status);
      setPassword("");
    } else {
      setFirstName(""); setLastName(""); setEmail(""); setPhone(""); setRoleId(""); setPassword(""); setStatus(true);
    }
  }

  const busy = create.isPending || update.isPending;
  const valid = isNew ? firstName.trim() && email.trim() && password.length >= 8 : firstName.trim();

  return (
    <Dialog open={openOverride || !!staff} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? "Add staff member" : "Edit staff member"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>First name</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Last name</Label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          {isNew && (
            <>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </>
          )}
          <div className="space-y-2">
            <Label>{isNew ? "Password (min 8 chars)" : "New password (leave blank to keep)"}</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={roleId || "none"} onValueChange={(v) => setRoleId(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="No role" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No role</SelectItem>
                {roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!isNew && (
            <div className="flex items-center justify-between">
              <Label className="font-normal">Active</Label>
              <Switch checked={status} onCheckedChange={setStatus} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy || !valid}
            onClick={async () => {
              if (isNew) {
                await create.mutateAsync({
                  f_name: firstName.trim(),
                  ...(lastName.trim() ? { l_name: lastName.trim() } : {}),
                  email: email.trim(),
                  ...(phone.trim() ? { phone: phone.trim() } : {}),
                  password,
                  ...(roleId ? { role_id: Number(roleId) } : {})
                });
              } else if (staff) {
                await update.mutateAsync({
                  id: staff.id,
                  body: {
                    f_name: firstName.trim(),
                    ...(lastName.trim() ? { l_name: lastName.trim() } : {}),
                    ...(roleId ? { role_id: Number(roleId) } : {}),
                    status,
                    ...(password ? { password } : {})
                  }
                });
              }
              onClose();
            }}>
            {busy && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- roles tab ----

function RolesTab() {
  const { data: catalogue } = usePermissionCatalogue();
  const { data: roles, isLoading } = useRoles();
  const del = useDeleteRole();
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <PlusIcon className="size-4" /> New role
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Permissions</TableHead>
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
              ) : (roles ?? []).map((r) => (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => setEditing(r)}>
                  <TableCell className="font-medium">
                    {r.name}
                    {r.is_system && <Badge className="ml-2" variant="secondary">System</Badge>}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {r.permissions.includes("*") ? "All permissions" : `${r.permissions.length} permissions`}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status ? "default" : "secondary"}>
                      {r.status ? "Active" : "Off"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {!r.is_system && (
                      <ConfirmDialog
                        title={`Delete role "${r.name}"?`}
                        description="Staff with this role lose all permissions."
                        confirmLabel="Delete"
                        variant="destructive"
                        onConfirm={() => del.mutateAsync(r.id)}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-red-600"
                            onClick={(e) => e.stopPropagation()}>
                            <Trash2Icon className="size-3.5" />
                          </Button>
                        }
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <RoleDialog
        role={editing}
        openOverride={createOpen}
        catalogue={catalogue?.permissions ?? []}
        onClose={() => { setEditing(null); setCreateOpen(false); }}
      />
    </div>
  );
}

function RoleDialog({
  role,
  openOverride,
  catalogue,
  onClose
}: {
  role: RoleRow | null;
  openOverride: boolean;
  catalogue: string[];
  onClose: () => void;
}) {
  const create = useCreateRole();
  const update = useUpdateRole();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState<string | null>(null);

  const key = role ? String(role.id) : openOverride ? "new" : null;
  if (key && loaded !== key) {
    setLoaded(key);
    if (role) {
      setName(role.name);
      setDescription(role.description ?? "");
      setSelected(new Set(role.permissions));
    } else {
      setName(""); setDescription(""); setSelected(new Set());
    }
  }

  const busy = create.isPending || update.isPending;
  const toggle = (p: string) =>
    setSelected((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });

  return (
    <Dialog open={openOverride || !!role} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{role ? "Edit role" : "New role"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} disabled={role?.is_system} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Permissions</Label>
            <div className="grid max-h-64 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-3 sm:grid-cols-3">
              {catalogue.map((p) => (
                <label key={p} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={selected.has(p)}
                    onCheckedChange={() => toggle(p)}
                    disabled={role?.is_system}
                  />
                  <span className="font-mono text-xs">{p}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy || !name.trim() || !!role?.is_system}
            onClick={async () => {
              const perms = Array.from(selected);
              if (role) {
                await update.mutateAsync({
                  id: role.id,
                  body: { name: name.trim(), description: description.trim() || undefined, permissions: perms }
                });
              } else {
                await create.mutateAsync({ name: name.trim(), description: description.trim() || undefined, permissions: perms });
              }
              onClose();
            }}>
            {busy && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
