import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserWithSettings } from "@/lib/supabase/queries/users";
import { getKeywords } from "@/lib/supabase/queries/keywords";
import { getUserPlan } from "@/lib/plans/limits";
import { SettingsPageClient } from "@/components/settings/settings-page-client";

export default async function SettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [userData, keywords, planData] = await Promise.all([
    getUserWithSettings(supabase, user.id),
    getKeywords(supabase, user.id),
    getUserPlan(supabase, user.id),
  ]);

  const hasActiveSubscription =
    planData.plan !== "basic" &&
    (planData.subscriptionStatus === "active" ||
      planData.subscriptionStatus === "trialing");

  return (
    <SettingsPageClient
      initialUser={userData}
      initialKeywords={keywords}
      hasActiveSubscription={hasActiveSubscription}
    />
  );
}
