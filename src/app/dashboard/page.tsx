import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { AdminDashboard } from "@/components/AdminDashboard";
import { CreatorDashboard } from "@/components/CreatorDashboard";
import { ReviewerDashboard } from "@/components/ReviewerDashboard";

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
