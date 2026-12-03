import { notFound } from "next/navigation";

import { generateMeta } from "@/lib/utils";
import { OrderDetail } from "./order-detail";

export async function generateMetadata() {
  return generateMeta({
    title: "Order detail",
    description: "Order details, timeline and actions.",
    canonical: "/orders"
  });
}

export default async function OrderDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    notFound();
  }
  return <OrderDetail id={orderId} />;
}
