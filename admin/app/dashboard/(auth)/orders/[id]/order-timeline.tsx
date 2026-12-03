import { CircleCheckIcon } from "lucide-react";

import { formatDateTime } from "@/lib/format";
import type { OrderTimelineStep } from "@/lib/api/endpoints/orders";

function stepLabel(step: OrderTimelineStep): string {
  const value = step.order_status ?? step.delivery_status ?? "update";
  return value
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Vertical timeline rendering the shared OrderStatusHistory (newest at the bottom). */
export function OrderTimeline({ steps }: { steps: OrderTimelineStep[] }) {
  if (!steps.length) {
    return <p className="text-muted-foreground text-sm">No timeline events yet.</p>;
  }
  return (
    <ol className="relative space-y-6 border-l pl-6">
      {steps.map((step, index) => (
        <li key={index} className="relative">
          <span className="bg-background absolute -left-[31px] flex size-5 items-center justify-center rounded-full border">
            <CircleCheckIcon className="text-primary size-4" />
          </span>
          <div className="space-y-0.5">
            <p className="text-sm font-medium">{stepLabel(step)}</p>
            <p className="text-muted-foreground text-xs">
              {formatDateTime(step.created_at)}
              {step.by ? ` · by ${step.by}` : ""}
            </p>
            {step.note && <p className="text-muted-foreground text-xs italic">{step.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
