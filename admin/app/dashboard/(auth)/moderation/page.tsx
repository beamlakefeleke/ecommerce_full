import { generateMeta } from "@/lib/utils";
import { ModerationView } from "./moderation-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Moderation",
    description: "Reported listings and moderation actions.",
    canonical: "/moderation"
  });
}

export default function ModerationPage() {
  return <ModerationView />;
}
