import { generateMeta } from "@/lib/utils";
import { AttributesView } from "./attributes-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Attributes",
    description: "Product attribute definitions.",
    canonical: "/attributes"
  });
}

export default function AttributesPage() {
  return <AttributesView />;
}
