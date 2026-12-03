import { generateMeta } from "@/lib/utils";
import { CampaignsView } from "./campaigns-view";

export async function generateMetadata() {
  return generateMeta({ title: "Campaigns", description: "Promotional campaigns.", canonical: "/marketing/campaigns" });
}
export default function CampaignsPage() { return <CampaignsView />; }
