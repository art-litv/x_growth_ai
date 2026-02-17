import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getPostQueue } from "@/lib/supabase/queries/queue";
import { getUser } from "@/lib/supabase/queries/users";
import { RepliesPageClient } from "@/components/replies/replies-page-client";
import {
  getUserPlan,
  getEffectiveLimits,
  getPlanLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";

export default async function RepliesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [queue, userData, planData] = await Promise.all([
    getPostQueue(supabase, user.id),
    getUser(supabase, user.id),
    getUserPlan(supabase, user.id),
  ]);

  const limits = planData.isAdmin
    ? ADMIN_LIMITS
    : getEffectiveLimits(planData.plan, planData.planLimitsOverride);

  // Calculate force refresh status
  let refreshCount = userData.daily_force_refresh_count ?? 0;
  const resetAt = userData.daily_force_refresh_reset_at;

  // Reset counter if past reset time
  if (resetAt && new Date(resetAt) <= new Date()) {
    refreshCount = 0;
  }

  const forceRefreshLimit = limits.maxDailyForceRefreshes;
  const forceRefreshRemaining = Math.max(0, forceRefreshLimit - refreshCount);
  const forceRefreshAllowed = limits.allowForceRefresh;

  return (
    <RepliesPageClient
      initialQueue={queue}
      userTimezone={userData.timezone || "UTC"}
      activeHoursStart={userData.active_hours_start ?? 9}
      activeHoursEnd={userData.active_hours_end ?? 21}
      forceRefreshAllowed={forceRefreshAllowed}
      forceRefreshRemaining={forceRefreshRemaining}
      forceRefreshLimit={forceRefreshLimit}
    />
  );
}
