import { generateMeta } from "@/lib/utils";
import { BannersView } from "./banners-view";

export async function generateMetadata() {
  return generateMeta({ title: "Banners", description: "House banners.", canonical: "/marketing/banners" });
}
export default function BannersPage() { return <BannersView />; }
