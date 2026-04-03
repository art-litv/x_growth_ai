import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { generateDashboardInsight } from "@/lib/gemini/client";
import { saveInsight } from "@/lib/supabase/queries/dashboard";
import { getPlanLimits, isPlanName } from "@/lib/plans/limits";

export async function GET() {
  const runId = await logCronJobStart("generate-insights");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Get all onboarded, non-suspended users with their plan
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select("id, subscription_plan, is_admin")
      .eq("onboarding_completed", true)
      .eq("is_suspended", false);

    if (usersError) throw usersError;
    if (!users || users.length === 0) {
      await logCronJobSuccess(runId, {
        usersProcessed: 0,
        itemsAffected: 0,
        message: "No eligible users",
      });
      return NextResponse.json({ success: true, generated: 0 });
    }

    const today = new Date().toISOString().split("T")[0];
    let generated = 0;
    let skippedPlan = 0;
    let skippedData = 0;
    let skippedExisting = 0;
    let errors = 0;

    for (const user of users) {
      try {
        // Check if allowAiInsights is enabled for this user's plan
        const isAdmin = user.is_admin ?? false;
        if (!isAdmin) {
          const plan = isPlanName(user.subscription_plan)
            ? user.subscription_plan
            : "basic";
          const limits = getPlanLimits(plan);
          if (!limits.allowAiInsights) {
            skippedPlan++;
            continue;
          }
        }

        // Check if insight already exists for today (skip if so — 1 per day)
        const { data: existing } = await supabase
          .from("daily_insights")
          .select("id")
          .eq("user_id", user.id)
          .eq("generated_at", today)
          .maybeSingle();

        if (existing) {
          skippedExisting++;
          continue;
        }

        // Fetch recent published posts for this user
        const { data: recentPosts } = await supabase
          .from("generated_posts")
          .select("views_count, likes_count, replies_count, published_at")
          .eq("user_id", user.id)
          .eq("status", "published")
          .not("published_at", "is", null)
          .order("published_at", { ascending: false })
          .limit(50);

        const postsForInsight = (recentPosts || [])
          .filter(
            (p: {
              published_at: string | null;
              views_count: number | null;
              likes_count: number | null;
              replies_count: number | null;
            }) => p.published_at,
          )
          .map(
            (p: {
              published_at: string | null;
              views_count: number | null;
              likes_count: number | null;
              replies_count: number | null;
            }) => ({
              publishedAt: p.published_at!,
              viewsCount: p.views_count || 0,
              likesCount: p.likes_count || 0,
              repliesCount: p.replies_count || 0,
            }),
          );

        // Need at least 5 posts for meaningful insights
        if (postsForInsight.length < 5) {
          skippedData++;
          continue;
        }

        const generatedInsight =
          await generateDashboardInsight(postsForInsight);

        await saveInsight(supabase, user.id, {
          insight_text: generatedInsight.insightText,
          action_text: generatedInsight.actionText,
          action_time: generatedInsight.actionTime,
        });

        generated++;
        console.log(
          `[generate-insights] Generated insight for user ${user.id}`,
        );
      } catch (e) {
        console.error(
          `[generate-insights] Error for user ${user.id}:`,
          e,
        );
        errors++;
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: users.length,
      itemsAffected: generated,
      skippedPlan,
      skippedData,
      skippedExisting,
      errors,
    });

    return NextResponse.json({
      success: true,
      generated,
      skippedPlan,
      skippedData,
      skippedExisting,
      errors,
      total: users.length,
    });
  } catch (error) {
    console.error("[generate-insights] Cron job error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to generate insights" },
      { status: 500 },
    );
  }
}
