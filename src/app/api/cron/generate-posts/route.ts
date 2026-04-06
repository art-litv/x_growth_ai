import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  generateSinglePostWithGemini,
  uploadFileToGemini,
} from "@/lib/gemini/client";
import { uploadFileToXAI, deleteFileFromXAI } from "@/lib/ai/xai-tools";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  getEffectiveLimits,
  getUserPlan,
  incrementPostCount,
} from "@/lib/plans/limits";
import {
  DEFAULT_POST_PROMPT,
  VOICE_STYLES,
} from "@/lib/constants/voice-styles";
import { MOCK_TWITTER_ACCESS_TOKEN } from "@/lib/twitter/test-mode";

// Allow up to 5 minutes for batch generation (used both when called directly and via cron)
export const maxDuration = 300;

// Stop processing 60s before the hard timeout to exit cleanly.
// Remaining posts will be picked up by the cron safety net (every 3 min).
const GENERATION_TIME_BUDGET_MS = 240_000;

// GET handler for Vercel cron — picks up orphaned draft posts with empty titles
export async function GET() {
  // Build a synthetic request with no postIds so the POST handler
  // falls through to its "fetch all pending drafts" query
  const syntheticRequest = new Request("http://localhost/api/cron/generate-posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  return POST(syntheticRequest);
}

export async function POST(request: Request) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) {
    return NextResponse.json(
      { error: "Twitter bearer token not configured" },
      { status: 500 },
    );
  }

  let postIds: string[] = [];
  try {
    const body = await request.json();
    postIds = body.postIds || [];
  } catch {}

  interface PendingPost {
    id: string;
    user_id: string;
    category_id: string | null;
    scheduled_date: string;
    schedule_run_id: string | null;
    post_description?: string | null;
  }

  try {
    let pendingPosts: PendingPost[] | null;
    if (postIds.length > 0) {
      const { data, error } = await supabase
        .from("generated_posts")
        .select("id, user_id, category_id, scheduled_date, schedule_run_id")
        .in("id", postIds);
      if (error) throw error;
      pendingPosts = data as unknown as PendingPost[];
    } else {
      // Cron fallback: pick up orphaned drafts created in the last 24 hours
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from("generated_posts")
        .select("id, user_id, category_id, scheduled_date, schedule_run_id")
        .eq("status", "draft")
        .or("title.is.null,title.eq.")
        .gte("created_at", cutoff)
        .limit(50);
      if (error) throw error;
      pendingPosts = data as unknown as PendingPost[];
    }

    // Fetch post_description separately (column may not exist in types yet)
    if (pendingPosts && pendingPosts.length > 0) {
      const ids = pendingPosts.map((p) => p.id);
      const { data: descData } = await supabase
        .from("generated_posts")
        .select("id, post_description" as unknown as string)
        .in("id", ids);
      if (descData) {
        const descMap = new Map(
          (
            descData as unknown as { id: string; post_description?: string }[]
          ).map((d) => [d.id, d.post_description]),
        );
        pendingPosts = pendingPosts.map((p) => ({
          ...p,
          post_description: descMap.get(p.id) || null,
        }));
      }
    }

    if (!pendingPosts || pendingPosts.length === 0) {
      return NextResponse.json({
        message: "No posts to generate",
        generated: 0,
      });
    }

    let generatedCount = 0;
    let stoppedEarly = false;
    const generationStart = Date.now();

    const categoryCache = new Map<
      string,
      {
        keywords: string[];
        examplePosts: string[];
        description: string;
        name: string;
        documentFiles: { uri: string; mimeType: string }[];
        xaiFileIds: string[];
      }
    >();

    // Cache for schedule run data (voice style, author, community)
    const scheduleRunCache = new Map<
      string,
      {
        voiceStyleId: string | null;
        voiceStylePrompt: string | null;
        authorUsername: string | null;
      }
    >();
    const userUsageCache = new Map<
      string,
      {
        monthlyPostCount: number;
        maxPostsPerMonth: number;
      }
    >();

    for (const post of pendingPosts) {
      // Stop before the hard timeout so the function exits cleanly
      const elapsed = Date.now() - generationStart;
      if (elapsed > GENERATION_TIME_BUDGET_MS) {
        console.log(
          `[generate-posts] Time budget exceeded (${Math.round(elapsed / 1000)}s). Generated ${generatedCount}/${pendingPosts.length}. Remaining posts will be picked up by cron.`,
        );
        stoppedEarly = true;
        break;
      }

      try {
        if (!post.category_id) {
          continue;
        }

        // Check if post still exists (user may have deleted it while generating)
        const { data: existingPost } = await supabase
          .from("generated_posts")
          .select("id")
          .eq("id", post.id)
          .single();

        if (!existingPost) {
          console.log(
            `[generate-posts] Skipping post ${post.id} - deleted by user`,
          );
          continue;
        }

        let userUsage = userUsageCache.get(post.user_id);
        if (!userUsage) {
          const userPlan = await getUserPlan(supabase, post.user_id);
          const limits = userPlan.isAdmin
            ? { maxPostsPerMonth: Infinity }
            : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

          userUsage = {
            monthlyPostCount: userPlan.monthlyPostCount,
            maxPostsPerMonth: limits.maxPostsPerMonth,
          };
          userUsageCache.set(post.user_id, userUsage);
        }

        if (userUsage.monthlyPostCount >= userUsage.maxPostsPerMonth) {
          console.log(
            `[generate-posts] Skipping post ${post.id}: user ${post.user_id} reached monthly post limit (${userUsage.monthlyPostCount}/${userUsage.maxPostsPerMonth})`,
          );

          // Avoid retry loops once the user's monthly cap has already been hit.
          await supabase
            .from("generated_posts")
            .update({ status: "failed" })
            .eq("id", post.id)
            .then(({ error: limitErr }) => {
              if (limitErr) {
                console.error(
                  `[generate-posts] Failed to mark post ${post.id} as failed after limit check:`,
                  limitErr,
                );
              }
            });
          continue;
        }

        // Fetch schedule run data for voice style and author
        let scheduleRunData = post.schedule_run_id
          ? scheduleRunCache.get(post.schedule_run_id)
          : null;
        if (post.schedule_run_id && !scheduleRunData) {
          const { data: scheduleRun } = await supabase
            .from("schedule_runs")
            .select("*")
            .eq("id", post.schedule_run_id)
            .single();

          interface ScheduleRunWithExtras {
            voice_style_prompt?: string | null;
            voice_style_id?: string | null;
            author_username?: string | null;
            community_id?: string | null;
          }
          const runData = scheduleRun as ScheduleRunWithExtras | null;

          console.log(
            `[generate-posts] Schedule run data: voice_style_id=${runData?.voice_style_id}, voice_style_prompt=${runData?.voice_style_prompt}, author_username=${runData?.author_username}, community_id=${runData?.community_id}`,
          );

          scheduleRunData = {
            voiceStyleId: runData?.voice_style_id || null,
            voiceStylePrompt: runData?.voice_style_prompt || null,
            authorUsername: runData?.author_username || null,
          };
          scheduleRunCache.set(post.schedule_run_id, scheduleRunData);
        }

        const { data: userData } = await supabase
          .from("users")
          .select("is_blue_verified, twitter_username, is_suspended, is_test_user")
          .eq("id", post.user_id)
          .single();

        if (userData?.is_suspended) {
          console.log(
            `[generate-posts] Skipping post ${post.id}: user ${post.user_id} is suspended`,
          );
          continue;
        }

        const twitter = createTwitterClient(
          userData?.is_test_user ? MOCK_TWITTER_ACCESS_TOKEN : bearerToken,
        );

        let categoryData = categoryCache.get(post.category_id);
        if (!categoryData) {
          const { data: category } = await supabase
            .from("categories")
            .select(
              `
              id,
              name,
              description,
              category_keywords (
                keyword:keywords (
                  keyword
                )
              ),
              category_followers (
                twitter_username
              )
            `,
            )
            .eq("id", post.category_id)
            .single();

          if (!category) {
            continue;
          }

          const keywords =
            (category.category_keywords
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ?.map((ck: any) => ck.keyword?.keyword)
              .filter(Boolean) as string[]) || [];

          const examplePosts: string[] = [];

          for (const keyword of keywords.slice(0, 3)) {
            try {
              const twitterPosts = await twitter.getTrendingByKeyword(
                keyword,
                5,
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch {}
          }

          const followers = category.category_followers || [];
          for (const follower of followers.slice(0, 3)) {
            try {
              const twitterPosts = await twitter.getUserTimeline(
                follower.twitter_username,
                2,
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch {}
          }

          categoryData = {
            keywords,
            examplePosts,
            description: category.description || "",
            name: category.name,
            documentFiles: [],
            xaiFileIds: [],
          };
          categoryCache.set(post.category_id, categoryData);
        }

        // Fetch and upload category documents to Gemini (if not already cached)
        if (categoryData.documentFiles.length === 0 && post.category_id) {
          const { data: categoryDocs } = await supabase
            .from("category_documents")
            .select("file_name, file_type, storage_path")
            .eq("category_id", post.category_id);

          if (categoryDocs && categoryDocs.length > 0) {
            console.log(
              `[cron/generate] Category ${categoryData.name}: Found ${categoryDocs.length} documents`,
            );
            const documentFiles: { uri: string; mimeType: string }[] = [];
            const xaiIds: string[] = [];
            for (const doc of categoryDocs) {
              try {
                const { data: fileData } = await supabase.storage
                  .from("topic-documents")
                  .download(doc.storage_path);

                if (fileData) {
                  const buffer = await fileData.arrayBuffer();

                  // Upload to xAI (reused across posts in this category)
                  try {
                    const xaiId = await uploadFileToXAI(
                      buffer,
                      doc.file_name,
                      doc.file_type,
                    );
                    xaiIds.push(xaiId);
                  } catch (e) {
                    console.warn(
                      `[cron] Failed to upload ${doc.file_name} to xAI:`,
                      e,
                    );
                  }

                  // Upload to Gemini (for fallback path)
                  const uploaded = await uploadFileToGemini({
                    buffer,
                    mimeType: doc.file_type,
                    fileName: doc.file_name,
                  });
                  if (uploaded) {
                    documentFiles.push(uploaded);
                  }
                }
              } catch (e) {
                console.error(`Failed to upload document ${doc.file_name}:`, e);
              }
            }
            // Update cache with documents (xAI file IDs reused for all posts in this category)
            categoryData = {
              ...categoryData,
              documentFiles,
              xaiFileIds: xaiIds,
            };
            categoryCache.set(post.category_id, categoryData);
          }
        }

        const { data: settings } = await supabase
          .from("user_settings")
          .select("post_prompt, default_tone_of_voice")
          .eq("user_id", post.user_id)
          .single();

        const basePrompt = settings?.post_prompt || DEFAULT_POST_PROMPT;

        const characterLimit = userData?.is_blue_verified ? 25000 : 280;

        let fullPrompt = basePrompt;
        if (categoryData.description) {
          fullPrompt = `Category: ${categoryData.name}\nDescription: ${categoryData.description}\n\n${basePrompt}`;
        }

        // Voice style: prefer schedule run data, fall back to user settings
        let voiceStylePrompt = scheduleRunData?.voiceStylePrompt || "";
        if (!voiceStylePrompt && settings?.default_tone_of_voice) {
          const vs = VOICE_STYLES.find(
            (s) => s.id === settings.default_tone_of_voice,
          );
          voiceStylePrompt = vs?.prompt || "";
        }

        let examplePostsToUse = [...categoryData.examplePosts];
        let styleInstruction = "";

        // "My Style" — fetch user's own tweets as style examples
        if (
          scheduleRunData?.voiceStyleId === "my-style" &&
          userData?.twitter_username
        ) {
          try {
            const myTweets = await twitter.getUserTimeline(
              userData.twitter_username,
              15,
            );
            examplePostsToUse = [
              ...myTweets.map((p: { text: string }) => p.text),
              ...examplePostsToUse,
            ];
            styleInstruction = `\n\nIMPORTANT: Study the writing style, tone, and patterns from posts by @${userData.twitter_username}. Your generated post should closely match their unique voice and style.`;
          } catch (e) {
            console.error(
              `[cron/generate] Failed to fetch user timeline for my-style:`,
              e,
            );
          }
        } else if (scheduleRunData?.authorUsername) {
          styleInstruction = `\n\nIMPORTANT: Study the writing style, tone, and patterns from the example posts by @${scheduleRunData.authorUsername}. Your generated post should closely match their unique voice and style.`;
        }

        // Fetch previous posts to avoid duplicate topics
        const { data: recentPosts } = await supabase
          .from("generated_posts")
          .select("content")
          .eq("user_id", post.user_id)
          .eq("category_id", post.category_id)
          .not("content", "eq", "")
          .order("created_at", { ascending: false })
          .limit(20);

        let previousPosts = recentPosts?.map((p) => p.content) || [];

        // Fallback: fetch ALL recent posts if no category-specific posts
        if (previousPosts.length === 0) {
          const { data: allRecentPosts } = await supabase
            .from("generated_posts")
            .select("content")
            .eq("user_id", post.user_id)
            .not("content", "eq", "")
            .order("created_at", { ascending: false })
            .limit(30);
          previousPosts = allRecentPosts?.map((p) => p.content) || [];
        }
        console.log(
          `[cron/generate] Post ${post.id}: Found ${previousPosts.length} previous posts to avoid duplicates`,
        );

        // Generate the post
        const generatedPost = await generateSinglePostWithGemini(
          fullPrompt + styleInstruction,
          examplePostsToUse.slice(0, 20),
          categoryData.keywords,
          previousPosts,
          characterLimit,
          categoryData.documentFiles,
          post.post_description || "",
          voiceStylePrompt,
          categoryData.xaiFileIds,
        );

        // Update the post in database
        const { error: updateError } = await supabase
          .from("generated_posts")
          .update({
            title: generatedPost.title,
            content: generatedPost.content,
            tags: categoryData.keywords,
          })
          .eq("id", post.id);

        if (updateError) {
          console.error(
            `[generate-posts] Failed to update post ${post.id}:`,
            updateError,
          );
        } else {
          console.log(
            `[generate-posts] Generated post ${post.id}: "${generatedPost.title?.slice(0, 50)}..."`,
          );
          generatedCount++;

          // Track monthly post usage
          userUsage.monthlyPostCount = await incrementPostCount(
            supabase,
            post.user_id,
            1,
          );

          // Save snapshot to schedule_runs for history (preserved even if post is deleted)
          if (post.schedule_run_id) {
            const postSnapshot = {
              id: post.id,
              title: generatedPost.title,
              content: generatedPost.content,
              category_id: post.category_id,
              category_name: categoryData.name,
              scheduled_date: post.scheduled_date,
            };

            // Get current snapshot and replace the pending entry for this post
            const { data: run } = await supabase
              .from("schedule_runs")
              .select("*")
              .eq("id", post.schedule_run_id)
              .single();

            interface SnapshotEntry {
              id: string;
              scheduled_date: string | null;
              category_id: string | null;
            }
            const runData = run as typeof run & {
              posts_snapshot?: SnapshotEntry[];
            };
            const currentSnapshot = runData?.posts_snapshot || [];
            // Find matching entry by scheduled_date and category_id (initial snapshot has pending-X id)
            const existingIndex = currentSnapshot.findIndex(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (p: any) =>
                p.scheduled_date === post.scheduled_date &&
                p.category_id === post.category_id,
            );
            if (existingIndex !== -1) {
              // Replace the pending entry with generated data
              currentSnapshot[existingIndex] = postSnapshot;
            } else {
              // Fallback: add if not found (shouldn't happen normally)
              currentSnapshot.push(postSnapshot);
            }

            // Update posts_snapshot (column added via migration)
            const { error: snapshotUpdateError } = await supabase
              .from("schedule_runs")
              .update({ posts_snapshot: currentSnapshot } as Record<
                string,
                unknown
              >)
              .eq("id", post.schedule_run_id);

            if (snapshotUpdateError) {
              console.error(
                `[generate-posts] Failed to update snapshot:`,
                snapshotUpdateError,
              );
            }
          }
        }
      } catch (e) {
        console.error(`[generate-posts] Error generating post ${post.id}:`, e);
        // Mark post as failed so the cron doesn't retry it endlessly
        await supabase
          .from("generated_posts")
          .update({ status: "failed" })
          .eq("id", post.id)
          .then(({ error: failErr }) => {
            if (failErr) console.error(`[generate-posts] Failed to mark post ${post.id} as failed:`, failErr);
          });
      }
    }

    // Clean up xAI files after all posts are generated
    for (const [, cached] of categoryCache) {
      for (const fileId of cached.xaiFileIds) {
        deleteFileFromXAI(fileId).catch(() => {});
      }
    }

    return NextResponse.json({
      message: stoppedEarly
        ? "Generation paused — remaining posts will be retried by cron"
        : "Generation complete",
      generated: generatedCount,
      total: pendingPosts.length,
      stoppedEarly,
    });
  } catch (error) {
    console.error("[generate-posts] Cron job error:", error);
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }
}
