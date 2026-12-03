import { generateMeta } from "@/lib/utils";
import { DocumentTypesView } from "./document-types-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Document Types",
    description: "Required KYC document types.",
    canonical: "/document-types"
  });
}

export default function DocumentTypesPage() {
  return <DocumentTypesView />;
}
