import { generateMeta } from "@/lib/utils";
import { DashboardOverview } from "./dashboard-overview";

export async function generateMetadata() {
  return generateMeta({
    title: "Dashboard",
    description: "addismart marketplace admin overview.",
    canonical: "/default"
  });
}

export default function Page() {
  return <DashboardOverview />;
}
