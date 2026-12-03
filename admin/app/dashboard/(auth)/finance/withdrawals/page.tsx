import { generateMeta } from "@/lib/utils";
import { WithdrawalsView } from "./withdrawals-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Withdrawals",
    description: "Vendor and driver withdrawal requests.",
    canonical: "/finance/withdrawals"
  });
}

export default function WithdrawalsPage() {
  return <WithdrawalsView />;
}
