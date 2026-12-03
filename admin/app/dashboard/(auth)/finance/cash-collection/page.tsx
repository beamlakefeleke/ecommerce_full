import { generateMeta } from "@/lib/utils";
import { CashCollectionView } from "./cash-collection-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Cash Collection",
    description: "Collect COD cash from drivers.",
    canonical: "/finance/cash-collection"
  });
}

export default function CashCollectionPage() {
  return <CashCollectionView />;
}
