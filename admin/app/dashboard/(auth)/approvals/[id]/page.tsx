import { notFound } from "next/navigation";

import { generateMeta } from "@/lib/utils";
import { ApprovalDetail } from "./approval-detail";

export async function generateMetadata() {
  return generateMeta({
    title: "Approval detail",
    description: "Review and decide on an approval request.",
    canonical: "/approvals"
  });
}

export default async function ApprovalDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId <= 0) notFound();
  return <ApprovalDetail id={requestId} />;
}
