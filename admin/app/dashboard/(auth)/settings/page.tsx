import { generateMeta } from "@/lib/utils";
import { SettingsView } from "./settings-view";

export async function generateMetadata() {
  return generateMeta({ title: "Settings", description: "Platform configuration.", canonical: "/settings" });
}
export default function SettingsPage() { return <SettingsView />; }
