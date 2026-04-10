import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  countLimitedAuthors,
  countAuthorGroups,
  hasActiveSubscription,
} from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const feature = url.searchParams.get("feature");
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    const userPlan = await getUserPlan(supabase, user.id);
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );
    const hasSubscription = hasActiveSubscription(userPlan.subscriptionStatus);

    // If a specific feature is requested, check it
    if (feature) {
      const value = limits[feature as keyof typeof limits];
      if (typeof value === "boolean") {
        return NextResponse.json({
          plan: userPlan.plan,
          feature,
          allowed: hasSubscription && value,
        });
      }

      // For numeric limits, fetch the current count
      let currentCount = 0;
      switch (feature) {
        case "maxAuthors": {
          currentCount = await countLimitedAuthors(supabase, user.id);
          break;
        }
        case "maxAuthorGroups": {
          currentCount = await countAuthorGroups(supabase, user.id);
          break;
        }
        case "maxCommunities": {
          const { count } = await supabase
            .from("user_communities")
            .select("community_id", { count: "exact", head: true })
            .eq("user_id", accountUserId);
          currentCount = count ?? 0;
          break;
        }
        case "maxTopics": {
          const { count } = await supabase
            .from("user_topics")
            .select("id", { count: "exact", head: true })
            .eq("user_id", accountUserId);
          currentCount = count ?? 0;
          break;
        }
        case "maxPostsPerMonth": {
          currentCount = userPlan.monthlyPostCount;
          break;
        }
        case "maxContentSources": {
          const { count } = await supabase
            .from("content_source_priorities")
            .select("id", { count: "exact", head: true })
            .eq("user_id", accountUserId)
            .eq("is_enabled", true);
          currentCount = count ?? 0;
          break;
        }
      }

      const max = value as number;
      return NextResponse.json({
        plan: userPlan.plan,
        feature,
        allowed: hasSubscription && currentCount < max,
        current: currentCount,
        max: hasSubscription ? max : 0,
      });
    }

    // Return full plan info
    return NextResponse.json({
      plan: userPlan.plan,
      subscriptionStatus: userPlan.subscriptionStatus,
      limits,
    });
  } catch (error) {
    console.error("Plan check error:", error);
    return NextResponse.json(
      { error: "Failed to check plan" },
      { status: 500 },
    );
  }
}
