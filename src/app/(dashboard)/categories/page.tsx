import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getCategories } from "@/lib/supabase/queries/categories";
import { CategoriesPageClient } from "@/components/categories/categories-page-client";
import { getUserPlan, getEffectiveLimits } from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

// Disable caching to always fetch fresh user preferences
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const { plan, planLimitsOverride, monthlyPostCount } = await getUserPlan(
    supabase,
    user.id,
  );
  const limits = getEffectiveLimits(plan, planLimitsOverride);

  const categories = await getCategories(supabase, user.id);

  // Get all global keywords for the user
  const { data: keywords } = await supabase
    .from("keywords")
    .select("*")
    .eq("user_id", accountUserId)
    .order("keyword", { ascending: true });

  // Get user settings for daily posts goal and default tone
  const { data: settings } = await supabase
    .from("user_settings")
    .select("daily_posts_goal, default_tone_of_voice")
    .eq("user_id", accountUserId)
    .single<{
      daily_posts_goal: number | null;
      default_tone_of_voice: string | null;
    }>();

  // Get user scheduling preferences and character limit
  const { data: userData } = await supabase
    .from("users")
    .select(
      "scheduling_start_time, scheduling_time_gap, twitter_character_limit",
    )
    .eq("id", accountUserId)
    .single<{
      scheduling_start_time: string | null;
      scheduling_time_gap: number | null;
      twitter_character_limit: number | null;
    }>();

  // Get scheduled posts with their categories
  // Note: scheduled_date and category_id columns need migration to be added
  let initialScheduledPosts: {
    id: string;
    title: string;
    content: string;
    categoryId: string;
    categoryName: string;
    categoryColor?: string | null;
    imageUrl?: string | null;
    imageSource?: "ai" | "user" | null;
    scheduledDate: Date;
    status: "generating" | "generated" | "published" | "failed";
    voiceStyleId?: string | null;
    authorUsername?: string | null;
    fromAgent?: boolean;
    contentRegenerationCount?: number;
    aiImageGenerationCount?: number;
    aiEditCount?: number;
  }[] = [];

  try {
    const { data: scheduledPosts } = await supabase
      .from("generated_posts")
      .select(
        `
        id,
        title,
        content,
        status,
        scheduled_date,
        category_id,
        image_url,
        image_source,
        content_regeneration_count,
        ai_image_generation_count,
        ai_edit_count,
        from_agent,
        categories (name, color),
        schedule_runs (voice_style_id, author_username)
      `,
      )
      .eq("user_id", accountUserId)
      .not("scheduled_date", "is", null)
      .order("scheduled_date", { ascending: true });

    // Transform posts for the client component
    initialScheduledPosts = ((scheduledPosts as unknown[]) || []).map(
      (post: unknown) => {
        const p = post as {
          id: string;
          title: string;
          content: string;
          status: string;
          scheduled_date: string;
          category_id: string;
          image_url: string | null;
          image_source: string | null;
          content_regeneration_count: number | null;
          ai_image_generation_count: number | null;
          ai_edit_count: number | null;
          from_agent: boolean | null;
          categories: { name: string; color: string | null } | null;
          schedule_runs: {
            voice_style_id: string | null;
            author_username: string | null;
          } | null;
        };
        // Posts with empty title are still being generated (unless explicitly failed)
        const isFailed = p.status === "failed";
        const isGenerating = !isFailed && (!p.title || p.title === "");
        // Use actual status from DB, but override to "generating" if title is empty
        const status = isFailed
          ? "failed"
          : isGenerating
            ? "generating"
            : p.status === "published"
              ? "published"
              : "generated";
        return {
          id: p.id,
          title: isFailed ? "Failed to generate" : isGenerating ? "Generating..." : p.title,
          content: p.content,
          categoryId: p.category_id || "",
          categoryName: p.categories?.name || "Unknown",
          categoryColor: p.categories?.color || null,
          imageUrl: p.image_url || null,
          imageSource: (p.image_source as "ai" | "user" | null) || null,
          scheduledDate: new Date(p.scheduled_date),
          status,
          voiceStyleId: p.schedule_runs?.voice_style_id || null,
          authorUsername: p.schedule_runs?.author_username || null,
          fromAgent: p.from_agent || false,
          contentRegenerationCount: p.content_regeneration_count || 0,
          aiImageGenerationCount: p.ai_image_generation_count || 0,
          aiEditCount: p.ai_edit_count || 0,
        } as {
          id: string;
          title: string;
          content: string;
          categoryId: string;
          categoryName: string;
          categoryColor: string | null;
          imageUrl: string | null;
          imageSource: "ai" | "user" | null;
          scheduledDate: Date;
          status: "generating" | "generated" | "published" | "failed";
          voiceStyleId: string | null;
          authorUsername: string | null;
          fromAgent: boolean;
          contentRegenerationCount: number;
          aiImageGenerationCount: number;
          aiEditCount: number;
        };
      },
    );
  } catch (e) {
    console.error(
      "Failed to fetch scheduled posts (migration may be needed):",
      e,
    );
  }

  return (
    <CategoriesPageClient
      initialCategories={categories}
      globalKeywords={keywords || []}
      dailyPostsGoal={settings?.daily_posts_goal || 2}
      defaultToneOfVoice={settings?.default_tone_of_voice || "professional"}
      initialScheduledPosts={initialScheduledPosts}
      schedulingStartTime={userData?.scheduling_start_time || "10:00"}
      schedulingTimeGap={userData?.scheduling_time_gap || 60}
      twitterCharacterLimit={userData?.twitter_character_limit || 280}
      allowHeatmap={limits.allowHeatmap}
      monthlyPostCount={monthlyPostCount}
      maxPostsPerMonth={limits.maxPostsPerMonth}
    />
  );
}
