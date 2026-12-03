import { generateMeta } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { ZonesLoader } from "./zones-loader";

export async function generateMetadata() {
  return generateMeta({
    title: "Zones",
    description: "Delivery zones with coverage polygons.",
    canonical: "/zones"
  });
}

export default function ZonesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Zones"
        description="Draw delivery zone coverage on the map"
      />
      <ZonesLoader />
    </div>
  );
}
