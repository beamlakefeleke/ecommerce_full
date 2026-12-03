import { generateMeta } from "@/lib/utils";
import { AdPlacementsView } from "./ad-placements-view";

export async function generateMetadata() {
  return generateMeta({ title: "Ad Placements", description: "Ad slots and prices.", canonical: "/marketing/ad-placements" });
}
export default function AdPlacementsPage() { return <AdPlacementsView />; }
