import { notFound } from "next/navigation";

import { generateMeta } from "@/lib/utils";
import { TicketDetail } from "./ticket-detail";

export async function generateMetadata() {
  return generateMeta({
    title: "Ticket",
    description: "Support ticket conversation.",
    canonical: "/support"
  });
}

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ticketId = Number(id);
  if (!Number.isInteger(ticketId) || ticketId <= 0) notFound();
  return <TicketDetail id={ticketId} />;
}
