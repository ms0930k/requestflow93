import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { RequestDetailView } from "@/components/RequestDetailView";

export const metadata: Metadata = {
  title: "Request Details",
};

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  return <RequestDetailView requestId={id} user={user} />;
}
