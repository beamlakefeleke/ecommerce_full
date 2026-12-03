import { generateMeta } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { OrdersTable } from "./orders-table";

export async function generateMetadata() {
  return generateMeta({
    title: "Orders",
    description: "Browse and manage every order on the marketplace.",
    canonical: "/orders"
  });
}

export default function OrdersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Orders" description="Every order across all stores and zones" />
      <OrdersTable />
    </div>
  );
}
