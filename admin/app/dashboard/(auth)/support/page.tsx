import { generateMeta } from "@/lib/utils";
import { SupportView } from "./support-view";

export async function generateMetadata() {
  return generateMeta({ title: "Support", description: "Support tickets.", canonical: "/support" });
}
export default function SupportPage() { return <SupportView />; }
