import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { AdminDashboard } from "@/components/AdminDashboard";
import { CreatorDashboard } from "@/components/CreatorDashboard";
import { ReviewerDashboard } from "@/components/ReviewerDashboard";

export async function generateMetadata(): Promise<Metadata> {
  const user = await getCurrentUser();
  if (!user) return { title: "Dashboard" };
  if (user.role === UserRole.COMPANY_ADMIN) {
    return { title: "Organization Administration" };
  }
  if (user.role === UserRole.REVIEWER) {
    return { title: "Review Queue" };
  }
  return { title: "My Requests" };
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role === UserRole.COMPANY_ADMIN) {
    return <AdminDashboard />;
  }
  if (user.role === UserRole.REVIEWER) {
    return <ReviewerDashboard />;
  }
  return <CreatorDashboard />;
}
