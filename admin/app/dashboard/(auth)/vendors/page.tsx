import { generateMeta } from "@/lib/utils";
import { VendorsView } from "./vendors-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Vendors",
    description: "Vendor accounts and stores.",
    canonical: "/vendors"
  });
}

export default function VendorsPage() {
  return <VendorsView />;
}
