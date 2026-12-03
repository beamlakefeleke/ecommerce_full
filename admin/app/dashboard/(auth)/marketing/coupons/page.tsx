import { generateMeta } from "@/lib/utils";
import { CouponsView } from "./coupons-view";

export async function generateMetadata() {
  return generateMeta({ title: "Coupons", description: "Platform coupons.", canonical: "/marketing/coupons" });
}
export default function CouponsPage() { return <CouponsView />; }
