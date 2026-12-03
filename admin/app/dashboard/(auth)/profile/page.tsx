import { generateMeta } from "@/lib/utils";
import { ProfileView } from "./profile-view";

export async function generateMetadata() {
  return generateMeta({ title: "Profile", description: "Your account and security settings.", canonical: "/profile" });
}
export default function ProfilePage() { return <ProfileView />; }
