import { generateMeta } from "@/lib/utils";
import { BrandsView } from "./brands-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Brands",
    description: "Product brands.",
    canonical: "/brands"
  });
}

export default function BrandsPage() {
  return <BrandsView />;
}
