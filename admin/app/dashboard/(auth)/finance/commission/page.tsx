import { generateMeta } from "@/lib/utils";
import { CommissionView } from "./commission-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Commission",
    description: "Commission rules by scope.",
    canonical: "/finance/commission"
  });
}

export default function CommissionPage() {
  return <CommissionView />;
}
