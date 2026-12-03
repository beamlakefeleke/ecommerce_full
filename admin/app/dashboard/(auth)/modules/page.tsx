import { generateMeta } from "@/lib/utils";
import { ModulesView } from "./modules-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Modules",
    description: "Marketplace business types and capability flags.",
    canonical: "/modules"
  });
}

export default function ModulesPage() {
  return <ModulesView />;
}
