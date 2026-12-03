import { generateMeta } from "@/lib/utils";
import { PushView } from "./push-view";

export async function generateMetadata() {
  return generateMeta({ title: "Push", description: "Push notification broadcast.", canonical: "/marketing/push" });
}
export default function PushPage() { return <PushView />; }
