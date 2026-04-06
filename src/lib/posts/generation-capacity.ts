import { SupabaseClient } from "@supabase/supabase-js";

import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { getEffectiveLimits, getUserPlan } from "@/lib/plans/limits";

export const POST_GENERATION_LIMIT_MESSAGE =
  "You've reached your monthly post limit. Pending scheduled posts already reserve your remaining quota.";

export interface PostGenerationCapacity {
  monthlyPostCount: number;
  pendingScheduledPostCount: number;
  maxPostsPerMonth: number;
}

export async function countPendingScheduledPosts(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { count, error } = await supabase
    .from("generated_posts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", workspaceUserId)
    .eq("status", "draft")
    .not("scheduled_date", "is", null)
    .or("title.is.null,title.eq.");

  if (error) {
    throw error;
  }

  return count ?? 0;
}

export async function getPostGenerationCapacity(
  supabase: SupabaseClient,
  userId: string,
): Promise<PostGenerationCapacity> {
  const userPlan = await getUserPlan(supabase, userId);
  const limits = getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

  return {
    monthlyPostCount: userPlan.monthlyPostCount,
    pendingScheduledPostCount: await countPendingScheduledPosts(
      supabase,
      userId,
    ),
    maxPostsPerMonth: limits.maxPostsPerMonth,
  };
}

export function getRemainingPostGenerationCapacity(
  capacity: PostGenerationCapacity,
): number {
  return Math.max(
    capacity.maxPostsPerMonth -
      capacity.monthlyPostCount -
      capacity.pendingScheduledPostCount,
    0,
  );
}

export function hasPostGenerationCapacity(
  capacity: PostGenerationCapacity,
  requestedCount: number,
): boolean {
  return (
    capacity.monthlyPostCount +
      capacity.pendingScheduledPostCount +
      requestedCount <=
    capacity.maxPostsPerMonth
  );
}

export function formatPostGenerationLimitMessage(
  requestedCount: number,
  capacity: PostGenerationCapacity,
): string {
  const remaining = getRemainingPostGenerationCapacity(capacity);
  if (remaining <= 0) {
    return POST_GENERATION_LIMIT_MESSAGE;
  }

  const slotLabel = remaining === 1 ? "slot" : "slots";
  return `This request needs ${requestedCount} post generation ${requestedCount === 1 ? "slot" : "slots"}, but you only have ${remaining} ${slotLabel} remaining this month after accounting for pending scheduled posts.`;
}
