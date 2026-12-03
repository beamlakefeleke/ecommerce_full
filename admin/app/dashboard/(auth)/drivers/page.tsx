import { generateMeta } from "@/lib/utils";
import { DriversView } from "./drivers-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Drivers",
    description: "Delivery partner accounts.",
    canonical: "/drivers"
  });
}

export default function DriversPage() {
  return <DriversView />;
}
