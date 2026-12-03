import { generateMeta } from "@/lib/utils";
import { StaffView } from "./staff-view";

export async function generateMetadata() {
  return generateMeta({ title: "Staff & Roles", description: "Admin staff and roles.", canonical: "/staff" });
}
export default function StaffPage() { return <StaffView />; }
