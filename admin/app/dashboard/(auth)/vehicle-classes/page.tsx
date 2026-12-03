import { generateMeta } from "@/lib/utils";
import { VehicleClassesView } from "./vehicle-classes-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Vehicle Classes",
    description: "Delivery vehicle classes and driver vehicle types.",
    canonical: "/vehicle-classes"
  });
}

export default function VehicleClassesPage() {
  return <VehicleClassesView />;
}
