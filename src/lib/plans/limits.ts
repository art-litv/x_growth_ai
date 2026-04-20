import { SupabaseClient } from "@supabase/supabase-js";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export type PlanName = "basic" | "test" | "pro" | "max";
export type SubscriptionStatus =
  | "inactive"
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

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
  allowAgenticResearch: boolean;
  allowBusinessDocs: boolean;
  maxDailyAgentRuns: number;
  maxContentSources: number;
}

const PLAN_LIMIT_OVERRIDE_KEYS = [
  "maxAuthors",
  "maxAuthorGroups",
  "maxCommunities",
  "maxTopics",
  "maxPostsPerMonth",
  "maxReplyRegensPerPost",
  "maxPostRegensPerPost",
  "maxDailyReplyGuyPosts",
  "maxDailyForceRefreshes",
  "allowImages",
  "allowAutoposting",
  "allowForceRefresh",
  "allowRespondToAll",
  "allowNotificationsAll",
  "allowAiInsights",
  "allowHeatmap",
  "allowAgenticResearch",
  "allowBusinessDocs",
  "maxDailyAgentRuns",
  "maxContentSources",
] as const satisfies ReadonlyArray<keyof PlanLimits>;

type TrialPlanLimitsOverrideMetadata = {
  __trial_limited?: true;
  __trial_base_override?: Partial<PlanLimits> | null;
};

type StoredPlanLimitsOverride = Partial<PlanLimits> &
  TrialPlanLimitsOverrideMetadata;

const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;
const THIRTY_DAYS_IN_MS = 30 * ONE_DAY_IN_MS;

/**
 * In-memory plan limits fallback.
 * The source of truth is the `plan_limits` DB table — use `getPlanLimitsFromDb`
 * when a supabase client is available. This constant is used for fast checks
 * when a DB round-trip is not desired (e.g. client components).
 */
export const PLAN_LIMITS: Record<PlanName, PlanLimits> = {
  basic: {
    plan: "basic",
    maxAuthors: 90,
    maxAuthorGroups: 3,
    maxCommunities: 5,
    maxTopics: 3,
    maxPostsPerMonth: 60,
    maxReplyRegensPerPost: 1,
    maxPostRegensPerPost: 0,
    maxDailyReplyGuyPosts: 20,
    maxDailyForceRefreshes: 3,
    allowImages: false,
    allowAutoposting: false,
    allowForceRefresh: true,
    allowRespondToAll: false,
    allowNotificationsAll: false,
    allowAiInsights: false,
    allowHeatmap: false,
    allowAgenticResearch: false,
    allowBusinessDocs: false,
    maxDailyAgentRuns: 0,
    maxContentSources: 1,
  },
  test: {
    plan: "test",
    maxAuthors: 90,
    maxAuthorGroups: 3,
    maxCommunities: 5,
    maxTopics: 3,
    maxPostsPerMonth: 3,
    maxReplyRegensPerPost: 1,
    maxPostRegensPerPost: 0,
    maxDailyReplyGuyPosts: 2,
    maxDailyForceRefreshes: 3,
    allowImages: false,
    allowAutoposting: false,
    allowForceRefresh: true,
    allowRespondToAll: false,
    allowNotificationsAll: false,
    allowAiInsights: false,
    allowHeatmap: false,
    allowAgenticResearch: false,
    allowBusinessDocs: false,
    maxDailyAgentRuns: 0,
    maxContentSources: 1,
  },
  pro: {
    plan: "pro",
    maxAuthors: 120,
    maxAuthorGroups: 4,
    maxCommunities: 10,
    maxTopics: 10,
    maxPostsPerMonth: 120,
    maxReplyRegensPerPost: 3,
    maxPostRegensPerPost: 3,
    maxDailyReplyGuyPosts: 50,
    maxDailyForceRefreshes: 4,
    allowImages: true,
    allowAutoposting: true,
    allowForceRefresh: true,
    allowRespondToAll: true,
    allowNotificationsAll: true,
    allowAiInsights: true,
    allowHeatmap: true,
    allowAgenticResearch: false,
    allowBusinessDocs: false,
    maxDailyAgentRuns: 0,
    maxContentSources: 4,
  },
  max: {
    plan: "max",
    maxAuthors: 150,
    maxAuthorGroups: 5,
    maxCommunities: 20,
    maxTopics: 20,
    maxPostsPerMonth: 180,
    maxReplyRegensPerPost: 3,
    maxPostRegensPerPost: 3,
    maxDailyReplyGuyPosts: 100,
    maxDailyForceRefreshes: 6,
    allowImages: true,
    allowAutoposting: true,
    allowForceRefresh: true,
    allowRespondToAll: true,
    allowNotificationsAll: true,
    allowAiInsights: true,
    allowHeatmap: true,
    allowAgenticResearch: true,
    allowBusinessDocs: true,
    maxDailyAgentRuns: 1,
    maxContentSources: 4,
  },
};

/**
 * Legacy alias for the highest built-in plan limits.
 * Admin status does not imply unlimited usage.
 */
export const ADMIN_LIMITS: PlanLimits = { ...PLAN_LIMITS.max };

export const FREE_TRIAL_LIMITS_OVERRIDE: Partial<PlanLimits> = Object.freeze({
  maxAuthors: 0,
  maxAuthorGroups: 1,
  maxCommunities: 1,
  maxPostsPerMonth: 3,
  maxDailyForceRefreshes: 2,
});

export const FREE_TRIAL_DAILY_GOAL_LIMITS = Object.freeze({
  comments: 5,
  posts: 1,
});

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
  const sanitizedOverride = sanitizePlanLimitsOverride(overrides);
  if (!sanitizedOverride) return base;
  return { ...base, ...sanitizedOverride, plan: base.plan };
}

export function isPlanName(value: string): value is PlanName {
  return (
    value === "basic" || value === "test" || value === "pro" || value === "max"
  );
}

function sanitizePlanLimitsOverride(
  overrides: Partial<PlanLimits> | null | undefined,
): Partial<PlanLimits> | null {
  if (!overrides) {
    return null;
  }

  const sanitized: Partial<PlanLimits> = {};
  for (const key of PLAN_LIMIT_OVERRIDE_KEYS) {
    const value = overrides[key];
    if (value !== undefined) {
      (sanitized as Record<string, unknown>)[key] = value;
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

export function isFreeTrialOverride(
  overrides: Partial<PlanLimits> | null | undefined,
): boolean {
  if (!overrides) {
    return false;
  }

  const metadata = overrides as StoredPlanLimitsOverride;
  if (metadata.__trial_limited !== true) {
    return false;
  }

  return Object.entries(FREE_TRIAL_LIMITS_OVERRIDE).every(
    ([key, value]) => overrides[key as keyof PlanLimits] === value,
  );
}

export function getStoredOverrideAfterTrial(
  overrides: Partial<PlanLimits> | null | undefined,
): Partial<PlanLimits> | null {
  if (!isFreeTrialOverride(overrides)) {
    return sanitizePlanLimitsOverride(overrides);
  }

  const metadata = overrides as StoredPlanLimitsOverride;
  return sanitizePlanLimitsOverride(metadata.__trial_base_override ?? null);
}

export function createFreeTrialOverride(
  existingOverrides: Partial<PlanLimits> | null | undefined,
): Partial<PlanLimits> {
  const metadataSource = existingOverrides as StoredPlanLimitsOverride | null;
  const baseOverride = isFreeTrialOverride(existingOverrides)
    ? sanitizePlanLimitsOverride(metadataSource?.__trial_base_override ?? null)
    : sanitizePlanLimitsOverride(existingOverrides);

  return {
    ...FREE_TRIAL_LIMITS_OVERRIDE,
    __trial_limited: true,
    __trial_base_override: baseOverride,
  } as Partial<PlanLimits>;
}

export function isLimitedFreeTrial(
  status: string | null | undefined,
  overrides: Partial<PlanLimits> | null | undefined,
): boolean {
  return (
    normalizeSubscriptionStatus(status) === "trialing" &&
    isFreeTrialOverride(overrides)
  );
}

export function getDailyGoalLimits(
  limits: PlanLimits,
  options?: {
    limitedFreeTrial?: boolean;
  },
) {
  if (options?.limitedFreeTrial) {
    return {
      comments: FREE_TRIAL_DAILY_GOAL_LIMITS.comments,
      posts: FREE_TRIAL_DAILY_GOAL_LIMITS.posts,
    };
  }

  return {
    comments: limits.maxDailyReplyGuyPosts,
    posts: Math.max(1, Math.floor(limits.maxPostsPerMonth / 30)),
  };
}

function getDefaultUsageResetAt(plan: PlanName, referenceDate = new Date()) {
  const duration = plan === "test" ? ONE_DAY_IN_MS : THIRTY_DAYS_IN_MS;
  return new Date(referenceDate.getTime() + duration).toISOString();
}

export function getUsageResetAt(
  plan: PlanName,
  subscriptionPeriodEnd: string | null | undefined,
  storedResetAt?: string | null,
  referenceDate = new Date(),
) {
  if (
    subscriptionPeriodEnd &&
    new Date(subscriptionPeriodEnd) > referenceDate
  ) {
    return subscriptionPeriodEnd;
  }

  if (storedResetAt && new Date(storedResetAt) > referenceDate) {
    return storedResetAt;
  }

  return getDefaultUsageResetAt(plan, referenceDate);
}

export function normalizeSubscriptionStatus(
  value: string | null | undefined,
): SubscriptionStatus {
  switch (value) {
    case "active":
    case "trialing":
    case "past_due":
    case "canceled":
    case "unpaid":
    case "incomplete":
    case "incomplete_expired":
    case "paused":
      return value;
    default:
      return "inactive";
  }
}

export function hasActiveSubscription(
  status: string | null | undefined,
): boolean {
  const normalizedStatus = normalizeSubscriptionStatus(status);
  return normalizedStatus === "active" || normalizedStatus === "trialing";
}

export function canManageBilling(status: string | null | undefined): boolean {
  return normalizeSubscriptionStatus(status) !== "inactive";
}

async function resolveWorkspaceUserId(
  supabase: SupabaseClient,
  userId: string,
): Promise<string> {
  return resolveWorkspaceAccountUserId(supabase, userId);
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
  subscriptionStatus: SubscriptionStatus;
  monthlyPostCount: number;
  subscriptionPeriodEnd: string | null;
  usageResetAt: string | null;
  isAdmin: boolean;
  planLimitsOverride: Partial<PlanLimits> | null;
}> {
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { data, error } = await supabase
    .from("users")
    .select(
      "subscription_plan, subscription_status, monthly_post_count, monthly_post_reset_at, subscription_period_end, is_admin, plan_limits_override",
    )
    .eq("id", workspaceUserId)
    .single();

  if (error) throw error;

  const plan = isPlanName(data.subscription_plan)
    ? data.subscription_plan
    : "basic";

  // Reset usage when the current billing/test cycle has elapsed.
  let monthlyPostCount = data.monthly_post_count ?? 0;
  const currentResetAt =
    data.subscription_period_end ?? data.monthly_post_reset_at ?? null;
  let usageResetAt = getUsageResetAt(
    plan,
    data.subscription_period_end,
    data.monthly_post_reset_at,
  );

  if (currentResetAt && new Date(currentResetAt) <= new Date()) {
    monthlyPostCount = 0;
    usageResetAt = getUsageResetAt(plan, null, null);
    await supabase
      .from("users")
      .update({
        monthly_post_count: 0,
        monthly_post_reset_at: usageResetAt,
      })
      .eq("id", workspaceUserId);
  }

  return {
    plan,
    subscriptionStatus: normalizeSubscriptionStatus(data.subscription_status),
    monthlyPostCount,
    subscriptionPeriodEnd: data.subscription_period_end ?? null,
    usageResetAt,
    isAdmin: data.is_admin ?? false,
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
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { data, error } = await supabase.rpc("increment_monthly_post_count", {
    p_user_id: workspaceUserId,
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
      .eq("id", workspaceUserId)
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
      .eq("id", workspaceUserId);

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
  const { plan, planLimitsOverride, subscriptionStatus } = await getUserPlan(
    supabase,
    userId,
  );
  if (!hasActiveSubscription(subscriptionStatus)) {
    return false;
  }
  const limits = getEffectiveLimits(plan, planLimitsOverride);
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
  const { plan, planLimitsOverride, subscriptionStatus } = await getUserPlan(
    supabase,
    userId,
  );
  if (!hasActiveSubscription(subscriptionStatus)) {
    return {
      allowed: false,
      current: currentCount,
      max: 0,
    };
  }
  const limits = getEffectiveLimits(plan, planLimitsOverride);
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
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { plan, planLimitsOverride } = await getUserPlan(
    supabase,
    workspaceUserId,
  );

  // Skip daily limit during onboarding
  const { data: userData, error: userError } = await supabase
    .from("users")
    .select(
      "daily_author_ops_count, daily_author_ops_date, onboarding_completed",
    )
    .eq("id", workspaceUserId)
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
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { data, error: fetchError } = await supabase
    .from("users")
    .select(
      "daily_author_ops_count, daily_author_ops_date, onboarding_completed",
    )
    .eq("id", workspaceUserId)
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
    .eq("id", workspaceUserId);

  if (updateError) throw updateError;
}

/**
 * Count authors that count against the plan's maxAuthors limit.
 * Public reference groups are excluded. Private imported lists still count
 * because they persist authors into the user's managed workspace.
 */
export async function countLimitedAuthors(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  // Get group IDs that are public references (from our DB)
  const { data: excludedGroups } = await supabase
    .from("author_groups")
    .select("id")
    .eq("user_id", workspaceUserId)
    .eq("is_public_reference", true);

  const excludedGroupIds = (excludedGroups || []).map((g) => g.id);

  // Count all authors EXCEPT those in public reference groups
  let query = supabase
    .from("user_content_authors")
    .select("id", { count: "exact", head: true })
    .eq("user_id", workspaceUserId);

  if (excludedGroupIds.length > 0) {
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
 * Count authors currently held in public reference groups.
 * These do not count against `maxAuthors`; they are gated by a separate
 * monthly import quota (see `getPublicMonthlyImportLimit`).
 */
export async function countPublicListAuthors(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { data: publicGroups } = await supabase
    .from("author_groups")
    .select("id")
    .eq("user_id", workspaceUserId)
    .eq("is_public_reference", true);

  const publicGroupIds = (publicGroups || []).map((g) => g.id);
  if (publicGroupIds.length === 0) {
    return 0;
  }

  const { count, error } = await supabase
    .from("user_content_authors")
    .select("id", { count: "exact", head: true })
    .eq("user_id", workspaceUserId)
    .in("group_id", publicGroupIds);

  if (error) {
    console.error("[countPublicListAuthors] Error:", error);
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
  const workspaceUserId = await resolveWorkspaceUserId(supabase, userId);
  const { count, error } = await supabase
    .from("author_groups")
    .select("id", { count: "exact", head: true })
    .eq("user_id", workspaceUserId);

  if (error) {
    console.error("[countAuthorGroups] Error:", error);
    throw error;
  }

  return count ?? 0;
}
