import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import {
  type PlanName,
  type PlanLimits,
  countLimitedAuthors,
  getEffectiveLimits,
  getUserPlan,
} from "@/lib/plans/limits";

export interface AuthorImportQuota {
  userId: string;
  periodStart: Date;
  privateAuthorsImported: number;
  publicAuthorsImported: number;
}

type ImportType = "private" | "public";

export type ImportCheckResult =
  | {
      allowed: true;
      remainingPrivate: number;
      privateMonthlyLimit: number;
    }
  | {
      allowed: false;
      reason:
        | "monthly_quota_exceeded"
        | "plan_cap_exceeded"
        | "public_soft_limit";
      privateMonthlyLimit?: number;
      resetDate?: Date;
      slotsAvailable?: number;
    };

type QuotaRow = {
  author_import_quota_period_start: string | null;
  private_authors_imported_this_month: number | null;
  public_authors_imported_this_month: number | null;
};

function readLimit(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

export const PUBLIC_MONTHLY_LIMIT = readLimit(
  process.env.PUBLIC_AUTHOR_IMPORT_MONTHLY_LIMIT,
  10_000,
);

export function getPrivateMonthlyImportLimit(
  plan: PlanName,
  planLimitsOverride: Partial<PlanLimits> | null,
) {
  const effectivePlanLimit = getEffectiveLimits(plan, planLimitsOverride).maxAuthors;
  return readLimit(
    process.env[
      `PRIVATE_AUTHOR_IMPORT_MONTHLY_LIMIT_${plan.toUpperCase()}` as
        | "PRIVATE_AUTHOR_IMPORT_MONTHLY_LIMIT_BASIC"
        | "PRIVATE_AUTHOR_IMPORT_MONTHLY_LIMIT_PRO"
        | "PRIVATE_AUTHOR_IMPORT_MONTHLY_LIMIT_MAX"
    ],
    effectivePlanLimit,
  );
}

function getMonthPeriodStart(referenceDate = new Date()) {
  return new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      1,
      0,
      0,
      0,
      0,
    ),
  );
}

function getPeriodStartKey(periodStart: Date) {
  return periodStart.toISOString().slice(0, 10);
}

function parsePeriodStart(periodStart: string | null | undefined) {
  if (!periodStart) return null;
  return new Date(`${periodStart}T00:00:00.000Z`);
}

export function getNextImportQuotaResetDate(periodStart: Date) {
  return new Date(
    Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 1),
  );
}

export function formatImportQuotaResetDate(resetDate: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(resetDate);
}

async function resetQuotaPeriodIfNeeded(
  supabase: SupabaseClient,
  workspaceUserId: string,
  quotaRow: QuotaRow,
): Promise<AuthorImportQuota> {
  const currentPeriodStart = getMonthPeriodStart();
  const currentPeriodKey = getPeriodStartKey(currentPeriodStart);
  const storedPeriodStart = parsePeriodStart(
    quotaRow.author_import_quota_period_start,
  );

  if (
    storedPeriodStart &&
    getPeriodStartKey(storedPeriodStart) === currentPeriodKey
  ) {
    return {
      userId: workspaceUserId,
      periodStart: storedPeriodStart,
      privateAuthorsImported:
        quotaRow.private_authors_imported_this_month ?? 0,
      publicAuthorsImported:
        quotaRow.public_authors_imported_this_month ?? 0,
    } satisfies AuthorImportQuota;
  }

  const { error: resetError } = await supabase
    .from("users")
    .update({
      author_import_quota_period_start: currentPeriodKey,
      private_authors_imported_this_month: 0,
      public_authors_imported_this_month: 0,
    })
    .eq("id", workspaceUserId);

  if (resetError) {
    throw resetError;
  }

  return {
    userId: workspaceUserId,
    periodStart: currentPeriodStart,
    privateAuthorsImported: 0,
    publicAuthorsImported: 0,
  } satisfies AuthorImportQuota;
}

function normalizeAuthorCount(authorCount: number) {
  if (!Number.isInteger(authorCount) || authorCount < 0) {
    throw new Error("authorCount must be a non-negative integer");
  }

  return authorCount;
}

export async function getAuthorImportQuota(
  supabase: SupabaseClient,
  userId: string,
): Promise<AuthorImportQuota> {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("users")
    .select(
      "author_import_quota_period_start, private_authors_imported_this_month, public_authors_imported_this_month",
    )
    .eq("id", workspaceUserId)
    .single();

  if (error) {
    throw error;
  }

  return resetQuotaPeriodIfNeeded(
    supabase,
    workspaceUserId,
    (data as QuotaRow | null) ?? {
      author_import_quota_period_start: null,
      private_authors_imported_this_month: 0,
      public_authors_imported_this_month: 0,
    },
  );
}

export async function checkImportAllowed(
  supabase: SupabaseClient,
  userId: string,
  list: { authorCount: number; isPrivate: boolean },
): Promise<ImportCheckResult> {
  const authorCount = normalizeAuthorCount(list.authorCount);
  const quota = await getAuthorImportQuota(supabase, userId);
  const { plan, isAdmin, planLimitsOverride } = await getUserPlan(
    supabase,
    userId,
  );

  if (isAdmin) {
    return {
      allowed: true,
      remainingPrivate: Infinity,
      privateMonthlyLimit: Infinity,
    };
  }

  const privateMonthlyLimit = getPrivateMonthlyImportLimit(
    plan,
    planLimitsOverride,
  );

  if (list.isPrivate) {
    if (quota.privateAuthorsImported + authorCount > privateMonthlyLimit) {
      return {
        allowed: false,
        reason: "monthly_quota_exceeded",
        privateMonthlyLimit,
        resetDate: getNextImportQuotaResetDate(quota.periodStart),
      };
    }

    const limits = getEffectiveLimits(plan, planLimitsOverride);
    const currentAuthorCount = await countLimitedAuthors(supabase, userId);
    const slotsAvailable = Math.max(0, limits.maxAuthors - currentAuthorCount);

    if (currentAuthorCount + authorCount > limits.maxAuthors) {
      return {
        allowed: false,
        reason: "plan_cap_exceeded",
        slotsAvailable,
      };
    }

    return {
      allowed: true,
      remainingPrivate: Math.max(
        0,
        privateMonthlyLimit - quota.privateAuthorsImported,
      ),
      privateMonthlyLimit,
    };
  }

  if (quota.publicAuthorsImported + authorCount > PUBLIC_MONTHLY_LIMIT) {
    return {
      allowed: false,
      reason: "public_soft_limit",
    };
  }

  return {
    allowed: true,
    remainingPrivate: Math.max(
      0,
      privateMonthlyLimit - quota.privateAuthorsImported,
    ),
    privateMonthlyLimit,
  };
}

export async function incrementImportQuota(
  supabase: SupabaseClient,
  userId: string,
  params: { type: ImportType; count: number },
): Promise<void> {
  const count = normalizeAuthorCount(params.count);
  if (count === 0) {
    return;
  }

  const quota = await getAuthorImportQuota(supabase, userId);
  const periodStartKey = getPeriodStartKey(quota.periodStart);

  const update =
    params.type === "private"
      ? {
          author_import_quota_period_start: periodStartKey,
          private_authors_imported_this_month:
            quota.privateAuthorsImported + count,
        }
      : {
          author_import_quota_period_start: periodStartKey,
          public_authors_imported_this_month:
            quota.publicAuthorsImported + count,
        };

  const { error } = await supabase
    .from("users")
    .update(update)
    .eq("id", quota.userId);

  if (error) {
    throw error;
  }
}
