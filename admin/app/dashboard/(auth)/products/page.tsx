import { generateMeta } from "@/lib/utils";
import { ProductsView } from "./products-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Products",
    description: "All products across stores.",
    canonical: "/products"
  });
}

export default function ProductsPage() {
  return <ProductsView />;
}
