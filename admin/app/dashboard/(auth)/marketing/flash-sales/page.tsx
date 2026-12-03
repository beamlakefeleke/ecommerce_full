import { generateMeta } from "@/lib/utils";
import { FlashSalesView } from "./flash-sales-view";

export async function generateMetadata() {
  return generateMeta({ title: "Flash Sales", description: "Time-boxed item discounts.", canonical: "/marketing/flash-sales" });
}
export default function FlashSalesPage() { return <FlashSalesView />; }
