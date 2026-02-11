import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserPlan } from "@/lib/plans/limits";
import { DashboardLayout } from "@/components/layout/dashboard-layout";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const userPlan = await getUserPlan(supabase, user.id);
    if (
      userPlan.betaExpiresAt &&
      new Date() >= new Date(userPlan.betaExpiresAt)
    ) {
      redirect("/beta-expired");
    }
  }

  return <DashboardLayout>{children}</DashboardLayout>;
}
