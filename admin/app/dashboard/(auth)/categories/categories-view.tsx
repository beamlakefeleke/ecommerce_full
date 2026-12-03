"use client";

import { useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  PencilIcon,
  FolderInputIcon,
  TagsIcon,
  Trash2Icon,
  Loader2Icon
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSession } from "@/providers/session-provider";
import { catalogApi, type CategoryNode } from "@/lib/api/endpoints/catalog";
import {
  useAttributes,
  useCreateCategory,
  useDeleteCategory,
  useMoveCategory,
  useSetCategoryAttributes,
  useUpdateCategory
} from "@/hooks/queries/use-catalog";

/** Flatten the tree for parent pickers. */
function flatten(nodes: CategoryNode[], depth = 0, acc: { id: number; label: string }[] = []) {
  for (const n of nodes) {
    acc.push({ id: n.id, label: `${"— ".repeat(depth)}${n.name}` });
    flatten(n.children, depth + 1, acc);
  }
  return acc;
}

export function CategoriesView() {
  const { can } = useSession();
  const [moduleFilter, setModuleFilter] = useState("all");

  const modules = useQuery({ queryKey: ["catalog", "modules"], queryFn: catalogApi.modules });
  const tree = useQuery({
    queryKey: ["catalog", "tree", moduleFilter === "all" ? "all" : Number(moduleFilter)],
    queryFn: () =>
      catalogApi.tree(moduleFilter === "all" ? undefined : Number(moduleFilter))
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryNode | null>(null);
  const [moving, setMoving] = useState<CategoryNode | null>(null);
  const [managingAttrs, setManagingAttrs] = useState<CategoryNode | null>(null);

  const create = useCreateCategory();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="The vendor catalog tree — unlimited depth, admin-created"
        actions={
          <>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Module" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                {(modules.data ?? []).map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {can("category.manage") && (
              <Button onClick={() => setCreateOpen(true)}>
                <PlusIcon className="size-4" /> New category
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="p-4">
          {tree.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : (tree.data ?? []).length ? (
            <div className="space-y-1">
              {(tree.data ?? []).map((root) => (
                <TreeRow
                  key={root.id}
                  node={root}
                  onEdit={setEditing}
                  onMove={setMoving}
                  onAttrs={setManagingAttrs}
                  onCreateChild={() => setCreateOpen(true)}
                />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground py-8 text-center text-sm">
              No categories yet — create the first one.
            </p>
          )}
        </CardContent>
      </Card>

      <CreateCategoryDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        modules={modules.data ?? []}
        tree={tree.data ?? []}
        pending={create.isPending}
        onSubmit={async (payload) => {
          await create.mutateAsync(payload);
          setCreateOpen(false);
        }}
      />

      <EditCategoryDialog
        category={editing}
        onOpenChange={(open) => !open && setEditing(null)}
      />

      <MoveCategoryDialog
        category={moving}
        tree={tree.data ?? []}
        onOpenChange={(open) => !open && setMoving(null)}
      />

      <CategoryAttributesDialog
        category={managingAttrs}
        onOpenChange={(open) => !open && setManagingAttrs(null)}
      />
    </div>
  );
}

// ---- tree row ----

function TreeRow({
  node,
  onEdit,
  onMove,
  onAttrs,
  onCreateChild,
  depth = 0
}: {
  node: CategoryNode;
  onEdit: (n: CategoryNode) => void;
  onMove: (n: CategoryNode) => void;
  onAttrs: (n: CategoryNode) => void;
  onCreateChild: () => void;
  depth?: number;
}) {
  const [open, setOpen] = useState(depth < 1);
  const del = useDeleteCategory();
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-1.5"
        style={{ paddingLeft: `${depth * 20 + 8}px` }}>
        {hasChildren ? (
          <button onClick={() => setOpen(!open)} className="text-muted-foreground shrink-0">
            {open ? <ChevronDownIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <span className="flex-1 truncate text-sm font-medium">{node.name}</span>
        {!node.status && <Badge variant="secondary">Disabled</Badge>}
        {node.featured && <Badge variant="outline">Featured</Badge>}
        {hasChildren && <span className="text-muted-foreground text-xs">{node.children.length} sub</span>}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7">
              <PencilIcon className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(node)}>
              <PencilIcon className="size-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onMove(node)}>
              <FolderInputIcon className="size-4" /> Move
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAttrs(node)}>
              <TagsIcon className="size-4" /> Attributes
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCreateChild}>
              <PlusIcon className="size-4" /> Add sub-category
            </DropdownMenuItem>
            <ConfirmDialog
              title={`Delete "${node.name}"?`}
              description="If it has items or sub-categories it will be disabled instead of deleted."
              confirmLabel="Delete"
              variant="destructive"
              onConfirm={() => del.mutateAsync(node.id)}
              trigger={
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={(e) => e.preventDefault()}
                  className="text-red-600">
                  <Trash2Icon className="size-4" /> Delete
                </DropdownMenuItem>
              }
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {open && hasChildren && (
        <div>
          {node.children.map((child) => (
            <TreeRow
              key={child.id}
              node={child}
              onEdit={onEdit}
              onMove={onMove}
              onAttrs={onAttrs}
              onCreateChild={onCreateChild}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---- dialogs ----

function CreateCategoryDialog({
  open,
  onOpenChange,
  modules,
  tree,
  pending,
  onSubmit
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modules: { id: number; module_name: string }[];
  tree: CategoryNode[];
  pending: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [parentId, setParentId] = useState("0");

  const parents = useMemo(() => flatten(tree), [tree]);

  async function submit() {
    if (!name.trim()) return;
    await onSubmit({
      name: name.trim(),
      module_id: parentId === "0" && moduleId ? Number(moduleId) : undefined,
      parent_id: parentId !== "0" ? Number(parentId) : undefined
    });
    setName("");
    setModuleId("");
    setParentId("0");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New category</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Smartphones" />
          </div>
          {parentId === "0" && (
            <div className="space-y-2">
              <Label>Module (top-level only)</Label>
              <Select value={moduleId} onValueChange={setModuleId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick a module" />
                </SelectTrigger>
                <SelectContent>
                  {modules.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.module_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2">
            <Label>Parent</Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Top level</SelectItem>
                {parents.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={pending || !name.trim()}>
            {pending && <Loader2Icon className="size-4 animate-spin" />} Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditCategoryDialog({
  category,
  onOpenChange
}: {
  category: CategoryNode | null;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateCategory();
  const [name, setName] = useState("");
  const [featured, setFeatured] = useState(false);
  const [status, setStatus] = useState(true);
  const [returnDays, setReturnDays] = useState("");
  const [loadedId, setLoadedId] = useState<number | null>(null);

  // Sync form when a different category opens.
  if (category && loadedId !== category.id) {
    setLoadedId(category.id);
    setName(category.name);
    setFeatured(category.featured);
    setStatus(category.status);
    setReturnDays("");
  }

  return (
    <Dialog open={!!category} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit category</DialogTitle>
        </DialogHeader>
        {category && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Return window (days)</Label>
              <Input
                type="number"
                value={returnDays}
                onChange={(e) => setReturnDays(e.target.value)}
                placeholder="Leave empty to keep"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Featured</Label>
              <Switch checked={featured} onCheckedChange={setFeatured} />
            </div>
            <div className="flex items-center justify-between">
              <Label>Enabled</Label>
              <Switch checked={status} onCheckedChange={setStatus} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={update.isPending || !name.trim()}
            onClick={async () => {
              if (!category) return;
              await update.mutateAsync({
                id: category.id,
                body: {
                  name: name.trim(),
                  featured,
                  status,
                  ...(returnDays !== "" ? { return_days: Number(returnDays) } : {})
                }
              });
              onOpenChange(false);
            }}>
            {update.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveCategoryDialog({
  category,
  tree,
  onOpenChange
}: {
  category: CategoryNode | null;
  tree: CategoryNode[];
  onOpenChange: (open: boolean) => void;
}) {
  const move = useMoveCategory();
  const [parentId, setParentId] = useState("0");

  // Exclude the category and its descendants (cannot move under own subtree).
  const parents = useMemo(() => {
    if (!category) return [];
    const excluded = new Set<number>([category.id]);
    const walk = (n: CategoryNode) => {
      excluded.add(n.id);
      n.children.forEach(walk);
    };
    category.children.forEach(walk);
    return flatten(tree).filter((p) => !excluded.has(p.id));
  }, [tree, category]);

  return (
    <Dialog open={!!category} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move &quot;{category?.name}&quot;</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>New parent</Label>
          <Select value={parentId} onValueChange={setParentId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Top level</SelectItem>
              {parents.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={move.isPending}
            onClick={async () => {
              if (!category) return;
              await move.mutateAsync({ id: category.id, parentId: Number(parentId) });
              onOpenChange(false);
            }}>
            {move.isPending && <Loader2Icon className="size-4 animate-spin" />} Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoryAttributesDialog({
  category,
  onOpenChange
}: {
  category: CategoryNode | null;
  onOpenChange: (open: boolean) => void;
}) {
  const setAttrs = useSetCategoryAttributes();
  const attributes = useAttributes();
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [loadedId, setLoadedId] = useState<number | null>(null);

  const assigned = useQuery({
    queryKey: ["catalog", "category-attributes", category?.id],
    queryFn: () => catalogApi.categoryAttributes(category!.id),
    enabled: !!category
  });

  if (category && loadedId !== category.id) {
    setLoadedId(category.id);
    setSelected({});
  }
  if (category && assigned.data && loadedId === category.id) {
    // Merge server state into selection once per load.
    const next: Record<number, boolean> = {};
    for (const a of assigned.data) next[a.attribute_id] = true;
    setSelected(next);
    setLoadedId(-category.id); // mark merged
  }

  const all = attributes.data ?? [];

  return (
    <Dialog open={!!category} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Attributes — {category?.name}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-xs">
          Attributes marked required drive the vendor&apos;s product form. Variant axes produce SKUs.
        </p>
        {attributes.isLoading ? (
          <Skeleton className="h-40" />
        ) : all.length ? (
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {all.map((attr) => (
              <label
                key={attr.id}
                className="hover:bg-accent flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5">
                <span className="text-sm">
                  {attr.name}
                  <span className="text-muted-foreground ml-2 text-xs">{attr.type}</span>
                </span>
                <Switch
                  checked={!!selected[attr.id]}
                  onCheckedChange={(v) => setSelected((s) => ({ ...s, [attr.id]: v }))}
                />
              </label>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No attribute definitions exist yet — create some under Attributes first.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={setAttrs.isPending}
            onClick={async () => {
              if (!category) return;
              await setAttrs.mutateAsync({
                id: category.id,
                attributes: Object.entries(selected)
                  .filter(([, v]) => v)
                  .map(([id]) => ({ attribute_id: Number(id) }))
              });
              onOpenChange(false);
            }}>
            {setAttrs.isPending && <Loader2Icon className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
