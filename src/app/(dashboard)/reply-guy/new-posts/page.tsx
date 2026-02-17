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

export default async function NewPostsPage() {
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

  let refreshCount = userData.daily_force_refresh_count ?? 0;
  const resetAt = userData.daily_force_refresh_reset_at;
  if (resetAt && new Date(resetAt) <= new Date()) {
    refreshCount = 0;
  }

  return (
    <div className="max-w-3xl mx-auto">
      <RepliesPageClient
        initialQueue={queue}
        userTimezone={userData.timezone || "UTC"}
        activeHoursStart={userData.active_hours_start ?? 9}
        activeHoursEnd={userData.active_hours_end ?? 21}
        twitterCharacterLimit={userData.twitter_character_limit || 280}
        forceRefreshAllowed={limits.allowForceRefresh}
        forceRefreshRemaining={Math.max(
          0,
          limits.maxDailyForceRefreshes - refreshCount,
        )}
        forceRefreshLimit={limits.maxDailyForceRefreshes}
      />
    </div>
  );
}
