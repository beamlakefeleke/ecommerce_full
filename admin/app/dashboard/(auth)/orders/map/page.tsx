import { generateMeta } from "@/lib/utils";
import { OrdersMapLoader } from "./map-loader";

export async function generateMetadata() {
  return generateMeta({
    title: "Order Map",
    description: "Active orders and drivers on the map.",
    canonical: "/orders/map"
  });
}

export default function OrdersMapPage() {
  return <OrdersMapLoader />;
}
