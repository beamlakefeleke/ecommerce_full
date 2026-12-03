import { generateMeta } from "@/lib/utils";
import { TransactionsView } from "./transactions-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Transactions",
    description: "Order money-split transactions.",
    canonical: "/finance/transactions"
  });
}

export default function TransactionsPage() {
  return <TransactionsView />;
}
