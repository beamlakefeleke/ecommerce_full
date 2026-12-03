import { generateMeta } from "@/lib/utils";
import { LiveBoard } from "./live-board";

export async function generateMetadata() {
  return generateMeta({
    title: "Live Board",
    description: "Active orders grouped by step.",
    canonical: "/orders/live"
  });
}

export default function LiveBoardPage() {
  return <LiveBoard />;
}
