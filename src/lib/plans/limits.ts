import { SupabaseClient } from "@supabase/supabase-js";

export type PlanName = "basic" | "pro" | "max" | "open_beta";

export interface PlanLimits {
  plan: PlanName;
  maxAuthors: number;
  maxAuthorGroups: number;
  maxCommunities: number;
  maxTopics: number;
  maxPostsPerMonth: number;
  maxReplyRegensPerPost: number;
  maxPostRegensPerPost: number;
  maxDailyReplyGuyPosts: number;
  maxDailyForceRefreshes: number;
  allowImages: boolean;
  allowAutoposting: boolean;
  allowForceRefresh: boolean;
  allowRespondToAll: boolean;
  allowNotificationsAll: boolean;
  allowAiInsights: boolean;
  allowHeatmap: boolean;
  allowBusinessDocs: boolean;
  maxContentSources: number;
}

/**
 * In-memory plan limits fallback.
 * The source of truth is the `plan_limits` DB table — use `getPlanLimitsFromDb`
 * when a supabase client is available. This constant is used for fast checks
 * when a DB round-trip is not desired (e.g. client components).
 */
export const PLAN_LIMITS: Record<PlanName, PlanLimits> = {
  open_beta: {
    plan: "open_beta",
    maxAuthors: 30,
    maxAuthorGroups: 5,
    maxCommunities: 10,
    maxTopics: 10,
    maxPostsPerMonth: 300,
    maxReplyRegensPerPost: 3,
    maxPostRegensPerPost: 3,
    maxDailyReplyGuyPosts: 50,
    maxDailyForceRefreshes: 3,
    allowImages: true,
    allowAutoposting: true,
    allowForceRefresh: true,
    allowRespondToAll: true,
    allowNotificationsAll: true,
    allowAiInsights: true,
    allowHeatmap: true,
    allowBusinessDocs: true,
    maxContentSources: 99,
  },
  basic: {
    plan: "basic",
    maxAuthors: 10,
    maxAuthorGroups: 5,
    maxCommunities: 5,
    maxTopics: 3,
    maxPostsPerMonth: 60,
    maxReplyRegensPerPost: 1,
    maxPostRegensPerPost: 0,
    maxDailyReplyGuyPosts: 20,
    maxDailyForceRefreshes: 2,
    allowImages: false,
    allowAutoposting: false,
    allowForceRefresh: true,
    allowRespondToAll: false,
    allowNotificationsAll: false,
    allowAiInsights: false,
    allowHeatmap: false,
    allowBusinessDocs: false,
    maxContentSources: 1,
  },
  pro: {
    plan: "pro",
    maxAuthors: 30,
    maxAuthorGroups: 10,
    maxCommunities: 10,
    maxTopics: 10,
    maxPostsPerMonth: 300,
    maxReplyRegensPerPost: 3,
    maxPostRegensPerPost: 3,
    maxDailyReplyGuyPosts: 50,
    maxDailyForceRefreshes: 5,
    allowImages: true,
    allowAutoposting: true,
    allowForceRefresh: true,
    allowRespondToAll: true,
    allowNotificationsAll: true,
    allowAiInsights: true,
    allowHeatmap: true,
    allowBusinessDocs: false,
    maxContentSources: 99,
  },
  max: {
    plan: "max",
    maxAuthors: 100,
    maxAuthorGroups: 30,
    maxCommunities: 20,
    maxTopics: 20,
    maxPostsPerMonth: 1000,
    maxReplyRegensPerPost: 3,
    maxPostRegensPerPost: 3,
    maxDailyReplyGuyPosts: 100,
    maxDailyForceRefreshes: 10,
    allowImages: true,
    allowAutoposting: true,
    allowForceRefresh: true,
    allowRespondToAll: true,
    allowNotificationsAll: true,
    allowAiInsights: true,
    allowHeatmap: true,
    allowBusinessDocs: true,
    maxContentSources: 99,
  },
};

/**
 * Unlimited limits for admin users — all features enabled, all caps set to Infinity.
 */
export const ADMIN_LIMITS: PlanLimits = {
  plan: "max",
  maxAuthors: Infinity,
  maxAuthorGroups: Infinity,
  maxCommunities: Infinity,
  maxTopics: Infinity,
  maxPostsPerMonth: Infinity,
  maxReplyRegensPerPost: Infinity,
  maxPostRegensPerPost: Infinity,
  maxDailyReplyGuyPosts: Infinity,
  maxDailyForceRefreshes: Infinity,
  allowImages: true,
  allowAutoposting: true,
  allowForceRefresh: true,
  allowRespondToAll: true,
  allowNotificationsAll: true,
  allowAiInsights: true,
  allowHeatmap: true,
  allowBusinessDocs: true,
  maxContentSources: Infinity,
};

export function getPlanLimits(plan: PlanName): PlanLimits {
  return PLAN_LIMITS[plan] ?? PLAN_LIMITS.basic;
}

/**
 * Returns effective limits: base plan limits merged with per-user overrides.
 */
export function getEffectiveLimits(
  plan: PlanName,
  overrides: Partial<PlanLimits> | null,
): PlanLimits {
  const base = getPlanLimits(plan);
  if (!overrides) return base;
  return { ...base, ...overrides, plan: base.plan };
}

export function isPlanName(value: string): value is PlanName {
  return (
    value === "basic" ||
    value === "pro" ||
    value === "max" ||
    value === "open_beta"
  );
}

/**
 * Fetch the user's current plan from the `users` table.
 * Also resets `monthly_post_count` if the reset date has passed.
 */
export async function getUserPlan(
  supabase: SupabaseClient,
  userId: string,
): Promise<{
  plan: PlanName;
  subscriptionStatus: string;
  monthlyPostCount: number;
  subscriptionPeriodEnd: string | null;
  isAdmin: boolean;
  betaExpiresAt: string | null;
  planLimitsOverride: Partial<PlanLimits> | null;
}> {
  const { data, error } = await supabase
    .from("users")
    .select(
      "subscription_plan, subscription_status, monthly_post_count, monthly_post_reset_at, subscription_period_end, is_admin, created_at, plan_limits_override",
    )
    .eq("id", userId)
    .single();

  if (error) throw error;

  // Open Beta: expires 7 days after registration, but no later than March 9, 2026
  const OPEN_BETA_DURATION_DAYS = 7;
  const OPEN_BETA_HARD_CUTOFF = new Date("2026-03-09T00:00:00Z");
  const createdAt = data.created_at ? new Date(data.created_at) : new Date();
  const userBetaExpiry = new Date(
    createdAt.getTime() + OPEN_BETA_DURATION_DAYS * 24 * 60 * 60 * 1000,
  );
  // Beta ends at the earlier of: 7 days after registration or hard cutoff
  const betaExpiry = userBetaExpiry < OPEN_BETA_HARD_CUTOFF
    ? userBetaExpiry
    : OPEN_BETA_HARD_CUTOFF;
  const isBetaExpired = new Date() >= betaExpiry;
  const betaExpiresAt = betaExpiry.toISOString();

  const plan: PlanName = isPlanName(data.subscription_plan)
    ? data.subscription_plan
    : isBetaExpired ? "basic" : "open_beta";

  // Auto-reset monthly post count if past the reset date
  let monthlyPostCount = data.monthly_post_count ?? 0;
  if (
    data.monthly_post_reset_at &&
    new Date(data.monthly_post_reset_at) <= new Date()
  ) {
    monthlyPostCount = 0;
    await supabase
      .from("users")
      .update({
        monthly_post_count: 0,
        monthly_post_reset_at: new Date(
          new Date().getFullYear(),
          new Date().getMonth() + 1,
          1,
        ).toISOString(),
      })
      .eq("id", userId);
  }

  return {
    plan,
    subscriptionStatus: "active",
    monthlyPostCount,
    subscriptionPeriodEnd: null,
    isAdmin: data.is_admin ?? false,
    betaExpiresAt,
    planLimitsOverride: data.plan_limits_override ?? null,
  };
}

/**
 * Increment the monthly post count for a user.
 * Returns the new count.
 */
export async function incrementPostCount(
  supabase: SupabaseClient,
  userId: string,
  count: number = 1,
): Promise<number> {
  const { data, error } = await supabase.rpc("increment_monthly_post_count", {
    p_user_id: userId,
    p_count: count,
  });

  if (error) {
    console.error(
      "[incrementPostCount] RPC failed:",
      error.message,
      "— trying fallback",
    );
    // Fallback: do it manually
    const { data: user, error: fetchErr } = await supabase
      .from("users")
      .select("monthly_post_count")
      .eq("id", userId)
      .single();

    if (fetchErr) {
      console.error(
        "[incrementPostCount] Fallback fetch failed:",
        fetchErr.message,
      );
      return 0;
    }

    const newCount = (user?.monthly_post_count ?? 0) + count;
    const { error: updateErr } = await supabase
      .from("users")
      .update({ monthly_post_count: newCount })
      .eq("id", userId);

    if (updateErr) {
      console.error(
        "[incrementPostCount] Fallback update failed:",
        updateErr.message,
      );
      return 0;
    }

    console.log(
      "[incrementPostCount] Fallback succeeded, new count:",
      newCount,
    );
    return newCount;
  }

  console.log("[incrementPostCount] RPC succeeded, new count:", data);
  return data;
}

/**
 * Check if a feature is allowed for the user's plan.
 */
export async function checkFeatureAllowed(
  supabase: SupabaseClient,
  userId: string,
  feature: keyof PlanLimits,
): Promise<boolean> {
  const { plan, isAdmin } = await getUserPlan(supabase, userId);
  if (isAdmin) return true;
  const limits = getPlanLimits(plan);
  const value = limits[feature];
  return typeof value === "boolean" ? value : true;
}

/**
 * Check a numeric limit (e.g., authors, communities, posts).
 * Returns { allowed, current, max }.
 */
export async function checkNumericLimit(
  supabase: SupabaseClient,
  userId: string,
  feature: keyof PlanLimits,
  currentCount: number,
): Promise<{ allowed: boolean; current: number; max: number }> {
  const { plan, isAdmin } = await getUserPlan(supabase, userId);
  if (isAdmin) return { allowed: true, current: currentCount, max: Infinity };
  const limits = getPlanLimits(plan);
  const max = limits[feature] as number;
  return {
    allowed: currentCount < max,
    current: currentCount,
    max,
  };
}

/**
 * Check if the user can perform `opsCount` more author add/delete operations today.
 * The daily limit equals maxAuthors from their plan.
 * Skipped entirely during onboarding (onboarding_completed = false).
 */
export async function checkDailyAuthorOps(
  supabase: SupabaseClient,
  userId: string,
  opsCount: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const { plan, isAdmin, planLimitsOverride } = await getUserPlan(
    supabase,
    userId,
  );
  if (isAdmin) return { allowed: true, remaining: Infinity };

  // Skip daily limit during onboarding
  const { data: userData, error: userError } = await supabase
    .from("users")
    .select("daily_author_ops_count, daily_author_ops_date, onboarding_completed")
    .eq("id", userId)
    .single();

  if (userError) throw userError;

  if (!userData.onboarding_completed) {
    return { allowed: true, remaining: Infinity };
  }

  const limits = getEffectiveLimits(plan, planLimitsOverride);
  const dailyLimit = limits.maxAuthors;

  const today = new Date().toISOString().slice(0, 10);
  const currentCount =
    userData.daily_author_ops_date === today
      ? (userData.daily_author_ops_count ?? 0)
      : 0;

  const remaining = Math.max(0, dailyLimit - currentCount);
  return {
    allowed: currentCount + opsCount <= dailyLimit,
    remaining,
  };
}

/**
 * Increment the daily author ops counter. Resets if the stored date is not today.
 * Skipped during onboarding so the counter starts fresh after onboarding.
 */
export async function incrementDailyAuthorOps(
  supabase: SupabaseClient,
  userId: string,
  count: number,
): Promise<void> {
  const { data, error: fetchError } = await supabase
    .from("users")
    .select("daily_author_ops_count, daily_author_ops_date, onboarding_completed")
    .eq("id", userId)
    .single();

  if (fetchError) throw fetchError;

  // Don't count ops during onboarding
  if (!data.onboarding_completed) return;

  const today = new Date().toISOString().slice(0, 10);
  const currentCount =
    data.daily_author_ops_date === today
      ? (data.daily_author_ops_count ?? 0)
      : 0;

  const { error: updateError } = await supabase
    .from("users")
    .update({
      daily_author_ops_count: currentCount + count,
      daily_author_ops_date: today,
    })
    .eq("id", userId);

  if (updateError) throw updateError;
}

/**
 * Count authors that count against the plan's maxAuthors limit.
 * Only authors in self-created groups (not public references, not imported lists) are counted.
 * Authors in groups with is_public_reference=true or source='list_import' are excluded.
 */
export async function countLimitedAuthors(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  // Get group IDs that are public references or imported lists
  const { data: excludedGroups } = await supabase
    .from("author_groups")
    .select("id")
    .eq("user_id", userId)
    .eq("is_public_reference", true);

  const excludedGroupIds = (excludedGroups || []).map((g) => g.id);

  // Count authors NOT in excluded groups and NOT from list_import source
  let query = supabase
    .from("user_content_authors")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .neq("source", "list_import");

  if (excludedGroupIds.length > 0) {
    // Also exclude authors directly in public reference groups (any source)
    query = query.not("group_id", "in", `(${excludedGroupIds.join(",")})`);
  }

  const { count, error } = await query;
  if (error) {
    console.error("[countLimitedAuthors] Error:", error);
    throw error;
  }

  return count ?? 0;
}

/**
 * Count all author groups for the user (self-created, imported, and public reference).
 * This counts against the plan's maxAuthorGroups limit.
 */
export async function countAuthorGroups(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("author_groups")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (error) {
    console.error("[countAuthorGroups] Error:", error);
    throw error;
  }

  return count ?? 0;
}
