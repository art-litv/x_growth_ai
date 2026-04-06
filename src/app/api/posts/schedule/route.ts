import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import {
  formatPostGenerationLimitMessage,
  getPostGenerationCapacity,
  hasPostGenerationCapacity,
} from "@/lib/posts/generation-capacity";

// Extend serverless function timeout so after() has enough time to generate all posts
export const maxDuration = 300;

interface ScheduledPostRequest {
  categoryId: string;
  categoryName: string;
  scheduledDate: string;
  voiceStyleId?: string;
  postDescription?: string;
}

interface ScheduleRunMetadata {
  dateRangeStart?: string;
  dateRangeEnd?: string;
  categories?: string[];
  startTime?: string;
  timeGap?: number;
  postsPerDay?: number;
  voiceStyleId?: string;
  voiceStylePrompt?: string;
  authorUsername?: string;
  communityId?: string;
}

export async function POST(request: Request) {
  try {
    const { posts, scheduleRunMetadata } = (await request.json()) as {
      posts: ScheduledPostRequest[];
      scheduleRunMetadata?: ScheduleRunMetadata;
    };

    if (!posts || posts.length === 0) {
      return NextResponse.json(
        { error: "Posts array is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const capacity = await getPostGenerationCapacity(supabase, user.id);
    if (!hasPostGenerationCapacity(capacity, posts.length)) {
      return NextResponse.json(
        {
          error: formatPostGenerationLimitMessage(posts.length, capacity),
          code: "POST_LIMIT_REACHED",
          remaining: Math.max(
            capacity.maxPostsPerMonth -
              capacity.monthlyPostCount -
              capacity.pendingScheduledPostCount,
            0,
          ),
        },
        { status: 403 },
      );
    }

    // Create initial posts snapshot (preserved even if posts are deleted before generation)
    // The cron job will update each entry with title/content after generation
    const initialSnapshot = posts.map((p, index) => ({
      id: `pending-${index}`,
      title: "",
      content: "",
      category_id: p.categoryId,
      category_name: p.categoryName,
      scheduled_date: p.scheduledDate,
      status: "pending",
    }));

    // Create a schedule run to track this batch (include all fields in initial insert)
    const insertData = {
      user_id: user.id,
      total_posts: posts.length,
      date_range_start: scheduleRunMetadata?.dateRangeStart || null,
      date_range_end: scheduleRunMetadata?.dateRangeEnd || null,
      categories: scheduleRunMetadata?.categories || [],
      start_time: scheduleRunMetadata?.startTime || null,
      time_gap: scheduleRunMetadata?.timeGap || null,
      posts_per_day: scheduleRunMetadata?.postsPerDay || null,
      voice_style_id: scheduleRunMetadata?.voiceStyleId || null,
      voice_style_prompt:
        scheduleRunMetadata?.voiceStylePrompt ||
        VOICE_STYLES.find((s) => s.id === scheduleRunMetadata?.voiceStyleId)
          ?.prompt ||
        null,
      author_username: scheduleRunMetadata?.authorUsername || null,
    };

    const { data: scheduleRun, error: runError } = await (
      supabase.from("schedule_runs") as unknown as {
        insert: (data: typeof insertData) => {
          select: () => {
            single: () => Promise<{
              data: { id: string } | null;
              error: Error | null;
            }>;
          };
        };
      }
    )
      .insert(insertData)
      .select()
      .single();

    if (runError || !scheduleRun) {
      console.error("Failed to create schedule run:", runError);
      return NextResponse.json(
        { error: "Failed to create schedule run" },
        { status: 500 },
      );
    }

    console.log("[schedule] Created schedule_run:", scheduleRun.id);

    // Update posts_snapshot separately (column not in initial types)
    const { error: snapshotError } = await supabase
      .from("schedule_runs")
      .update({ posts_snapshot: initialSnapshot } as Record<string, unknown>)
      .eq("id", scheduleRun.id);

    if (snapshotError) {
      console.error("Failed to save posts snapshot:", snapshotError);
    }

    // Insert scheduled posts immediately with draft status
    const postsToInsert = posts.map((p) => ({
      user_id: user.id,
      category_id: p.categoryId,
      title: "",
      content: "",
      status: "draft",
      scheduled_date: p.scheduledDate,
      tags: [],
      schedule_run_id: scheduleRun.id,
      post_description: p.postDescription || null,
    }));

    // Use type assertion for new columns
    const { data: insertedPosts, error } = await (
      supabase as unknown as {
        from: (table: string) => {
          insert: (data: unknown[]) => {
            select: () => Promise<{
              data:
                | { id: string; scheduled_date: string; category_id: string }[]
                | null;
              error: Error | null;
            }>;
          };
        };
      }
    )
      .from("generated_posts")
      .insert(postsToInsert)
      .select();

    if (error) {
      console.error("Failed to insert posts:", error);
      return NextResponse.json(
        { error: "Failed to create posts", details: error.message },
        { status: 500 },
      );
    }

    const postIds = insertedPosts?.map((p) => p.id) || [];

    // Fire parallel HTTP requests in batches of 5 posts each.
    // Each request spawns a SEPARATE serverless invocation with its own 300s timeout,
    // so 28 posts = 6 parallel invocations instead of 1 sequential one.
    // The cron job (every 3 min) acts as a safety net for any stragglers.
    after(async () => {
      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : null);

      if (!baseUrl) {
        console.error(
          "[schedule] No base URL available for batch generation triggers",
        );
        return;
      }

      const BATCH_SIZE = 5;
      const batches: string[][] = [];
      for (let i = 0; i < postIds.length; i += BATCH_SIZE) {
        batches.push(postIds.slice(i, i + BATCH_SIZE));
      }

      console.log(
        `[schedule] Triggering generation for ${postIds.length} posts in ${batches.length} parallel batches`,
      );

      const results = await Promise.allSettled(
        batches.map((batch, idx) =>
          fetch(`${baseUrl}/api/cron/generate-posts`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-cron-secret": process.env.CRON_SECRET || "",
            },
            body: JSON.stringify({ postIds: batch }),
          }).then(async (res) => {
            const body = await res.json().catch(() => null);
            console.log(
              `[schedule] Batch ${idx + 1}/${batches.length}: status=${res.status}`,
              body,
            );
            return body;
          }),
        ),
      );

      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        console.error(
          `[schedule] ${failed.length}/${batches.length} batches failed. Cron will retry remaining posts.`,
        );
      }
    });

    return NextResponse.json({ posts: insertedPosts });
  } catch (error) {
    console.error("Failed to schedule posts:", error);
    return NextResponse.json(
      { error: "Failed to schedule posts" },
      { status: 500 },
    );
  }
}
