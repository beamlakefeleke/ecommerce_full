import { generateMeta } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { ApprovalsTable } from "./approvals-table";

export async function generateMetadata() {
  return generateMeta({
    title: "Approvals",
    description: "Vendor, driver, product and ad approval queue.",
    canonical: "/approvals"
  });
}

export default function ApprovalsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Approvals"
        description="Review new vendors, drivers, products and paid ads"
      />
      <ApprovalsTable />
    </div>
  );
}
