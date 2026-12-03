import { generateMeta } from "@/lib/utils";
import { ProductsView } from "../products-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Product Trash",
    description: "Soft-deleted products: restore or permanent delete.",
    canonical: "/products/trash"
  });
}

export default function ProductTrashPage() {
  return <ProductsView trash />;
}
