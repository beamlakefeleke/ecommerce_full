import { generateMeta } from "@/lib/utils";
import { CategoriesView } from "./categories-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Categories",
    description: "Manage the marketplace category tree.",
    canonical: "/categories"
  });
}

export default function CategoriesPage() {
  return <CategoriesView />;
}
