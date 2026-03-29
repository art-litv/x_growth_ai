import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getPostQueue } from "@/lib/supabase/queries/queue";
import { getUser } from "@/lib/supabase/queries/users";
import { RepliesViewSwitcher } from "@/components/replies/replies-view-switcher";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export default async function NewPostsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const [queue, userData, planData] = await Promise.all([
    getPostQueue(supabase, user.id),
    getUser(supabase, accountUserId),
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

  // Queue expiry: if youngest post is >2 hours old, expire all pending posts
  let effectiveQueue = queue;
  if (queue.length > 0) {
    const youngestCreatedAt = queue.reduce((latest, post) => {
      const t = post.twitter_created_at
        ? new Date(post.twitter_created_at).getTime()
        : 0;
      return t > latest ? t : latest;
    }, 0);

    const twoHoursMs = 2 * 60 * 60 * 1000;
    if (Date.now() - youngestCreatedAt > twoHoursMs) {
      // Expire all pending posts server-side
      const serviceSupabase = createServiceClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
      );
      await serviceSupabase
        .from("post_queue")
        .update({ status: "expired" })
        .eq("user_id", accountUserId)
        .eq("status", "pending");

      effectiveQueue = [];
    }
  }

  const dailyFetchLimit = limits.maxDailyForceRefreshes;
  const dailyFetchesRemaining = Math.max(0, dailyFetchLimit - refreshCount);

  return (
    <div className="max-w-3xl mx-auto">
      <RepliesViewSwitcher
        initialQueue={effectiveQueue}
        userTimezone={userData.timezone || "UTC"}
        twitterCharacterLimit={userData.twitter_character_limit || 280}
        dailyFetchesRemaining={dailyFetchesRemaining}
        dailyFetchLimit={dailyFetchLimit}
      />
    </div>
  );
}
