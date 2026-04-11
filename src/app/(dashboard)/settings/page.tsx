import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserWithSettings } from "@/lib/supabase/queries/users";
import { getKeywords } from "@/lib/supabase/queries/keywords";
import {
  getDailyGoalLimits,
  getEffectiveLimits,
  getUserPlan,
  hasActiveSubscription,
  isLimitedFreeTrial,
} from "@/lib/plans/limits";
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

  const effectiveLimits = getEffectiveLimits(
    planData.plan,
    planData.planLimitsOverride,
  );
  const dailyGoalLimits = getDailyGoalLimits(effectiveLimits, {
    limitedFreeTrial: isLimitedFreeTrial(
      planData.subscriptionStatus,
      planData.planLimitsOverride,
    ),
  });

  return (
    <SettingsPageClient
      initialUser={userData}
      initialKeywords={keywords}
      dailyGoalLimits={dailyGoalLimits}
      hasActiveSubscription={hasActiveSubscription(
        planData.subscriptionStatus,
      )}
    />
  );
}
