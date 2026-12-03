import { generateMeta } from "@/lib/utils";
import { ReportsView } from "./reports-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Reports",
    description: "Sales, commission and performance reports.",
    canonical: "/reports"
  });
}

export default function ReportsPage() {
  return <ReportsView />;
}
