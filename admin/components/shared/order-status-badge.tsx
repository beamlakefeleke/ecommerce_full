import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Visual mapping for order_status and delivery_status values from the backend. */
const ORDER_STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  confirmed: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400",
  processing: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-400",
  handover: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-400",
  picked_up: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-400",
  delivered: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  canceled: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400",
  refund_requested: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-400",
  refunded: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-400",
  failed: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400"
};

const DELIVERY_STATUS_STYLES: Record<string, string> = {
  not_requested: "bg-muted text-muted-foreground",
  searching: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  assigned: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400",
  no_driver: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400"
};

function humanize(value: string): string {
  return value
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function OrderStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={cn("border-transparent", ORDER_STATUS_STYLES[status])}>
      {humanize(status)}
    </Badge>
  );
}

export function DeliveryStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={cn("border-transparent", DELIVERY_STATUS_STYLES[status])}>
      {humanize(status)}
    </Badge>
  );
}
