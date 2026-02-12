import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  generateSinglePostWithGemini,
  generateImageWithGemini,
} from "@/lib/gemini/client";
import {
  createPostGeneration,
  updatePostGeneration,
  createGeneratedPost,
} from "@/lib/supabase/queries/posts";
import { getCategory } from "@/lib/supabase/queries/categories";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import {
  DEFAULT_POST_PROMPT,
  VOICE_STYLES,
} from "@/lib/constants/voice-styles";
import {
  getUserPlan,
  getPlanLimits,
  incrementPostCount,
} from "@/lib/plans/limits";

export async function POST(request: Request) {
  const encoder = new TextEncoder();
  let isClosed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (isClosed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          isClosed = true;
        }
      };

      const closeStream = () => {
        if (isClosed) return;
        isClosed = true;
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      // Handle client disconnect
      request.signal.addEventListener("abort", () => {
        isClosed = true;
      });

      try {
        const {
          categoryId,
          count,
          customPrompt: generationPrompt,
          generateImages,
          imagePrompt,
        } = await request.json();

        if (!categoryId || !count) {
          send({ error: "Category ID and count are required" });
          closeStream();
          return;
        }

        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          send({ error: "Unauthorized" });
          closeStream();
          return;
        }

        const bearerToken = process.env.TWITTER_BEARER_TOKEN;
        if (!bearerToken) {
          send({ error: "Twitter bearer token not configured" });
          closeStream();
          return;
        }

        // Get user's premium status and plan
        const { data: userData } = await supabase
          .from("users")
          .select("is_blue_verified")
          .eq("id", user.id)
          .single();

        const characterLimit = userData?.is_blue_verified ? 25000 : 280;

        // --- Plan limit enforcement (admins bypass all limits) ---
        const userPlan = await getUserPlan(supabase, user.id);
        const limits = userPlan.isAdmin
          ? (await import("@/lib/plans/limits")).ADMIN_LIMITS
          : getPlanLimits(userPlan.plan);

        // Check monthly post limit
        if (
          !userPlan.isAdmin &&
          userPlan.monthlyPostCount + count > limits.maxPostsPerMonth
        ) {
          const remaining = Math.max(
            0,
            limits.maxPostsPerMonth - userPlan.monthlyPostCount,
          );
          send({
            error: `Monthly post limit reached. You have ${remaining} posts remaining on your ${userPlan.plan} plan. Upgrade for more.`,
            type: "plan_limit",
            limit: limits.maxPostsPerMonth,
            used: userPlan.monthlyPostCount,
            remaining,
          });
          closeStream();
          return;
        }

        // Check image generation permission
        if (generateImages && !limits.allowImages) {
          send({
            error:
              "AI image generation is not available on your current plan. Upgrade to Pro to unlock this feature.",
            type: "plan_limit",
          });
          closeStream();
          return;
        }

        // Create generation record
        const generation = await createPostGeneration(supabase, {
          user_id: user.id,
          category_id: categoryId,
          total_count: count,
        });

        send({
          type: "started",
          generation,
          generated_count: 0,
          total_count: count,
        });

        // Update status to generating
        await updatePostGeneration(supabase, generation.id, {
          status: "generating",
        });

        // Get category with keywords and followers
        const category = await getCategory(supabase, categoryId);
        const keywords =
          category.category_keywords
            ?.map((ck: { keyword: { keyword: string } }) => ck.keyword?.keyword)
            .filter(Boolean) || [];
        const followers = category.category_followers || [];

        // Get user settings for prompt and voice style
        const settings = await getUserSettings(supabase, user.id);
        const basePrompt = settings.post_prompt || DEFAULT_POST_PROMPT;
        console.log(
          "[stream] settings.default_tone_of_voice:",
          JSON.stringify(settings.default_tone_of_voice),
        );
        const voiceStyle = VOICE_STYLES.find(
          (s) => s.id === settings.default_tone_of_voice,
        );
        console.log(
          "[stream] voiceStyle found:",
          voiceStyle?.id,
          "prompt length:",
          voiceStyle?.prompt?.length,
        );
        const voiceStylePrompt = voiceStyle?.prompt || "";

        // Fetch recent posts for this category to avoid duplicate topics
        const { data: recentPosts } = await supabase
          .from("generated_posts")
          .select("content")
          .eq("user_id", user.id)
          .eq("category_id", categoryId)
          .order("created_at", { ascending: false })
          .limit(20);

        let previousPostsFromDB = recentPosts?.map((p) => p.content) || [];

        // If no category-specific posts found, fetch ALL recent posts as fallback
        if (previousPostsFromDB.length === 0) {
          const { data: allRecentPosts } = await supabase
            .from("generated_posts")
            .select("content")
            .eq("user_id", user.id)
            .not("content", "eq", "")
            .order("created_at", { ascending: false })
            .limit(30);
          previousPostsFromDB = allRecentPosts?.map((p) => p.content) || [];
        }
        console.log(
          `[stream] Found ${previousPostsFromDB.length} previous posts to avoid duplicates`,
        );

        // Build settings prompt (from DB + category context)
        let fullPrompt = basePrompt;
        if (category.description) {
          fullPrompt = `Category: ${category.name}\nDescription: ${category.description}\n\n${basePrompt}`;
        }

        // Fetch example posts from Twitter
        const twitter = createTwitterClient(bearerToken);
        const examplePosts: string[] = [];

        send({ type: "status", message: "Fetching trending posts..." });

        // Get trending posts by keywords (50%)
        const keywordsToFetch = keywords.slice(0, 3);
        for (const keyword of keywordsToFetch) {
          try {
            const posts = await twitter.getTrendingByKeyword(keyword, 5);
            examplePosts.push(...posts.map((p) => p.text));
          } catch (e) {
            console.error(`Failed to fetch trending for ${keyword}:`, e);
          }
        }

        // Get posts from followed accounts (50%)
        const followersToFetch = followers.slice(0, 5);
        for (const follower of followersToFetch) {
          try {
            const posts = await twitter.getUserTimeline(
              follower.twitter_username,
              2,
            );
            examplePosts.push(...posts.map((p) => p.text));
          } catch (e) {
            console.error(
              `Failed to fetch timeline for ${follower.twitter_username}:`,
              e,
            );
          }
        }

        send({ type: "status", message: "Generating posts..." });

        // Generate posts one at a time - start with previous posts to avoid duplicates
        const generatedContents: string[] = [...previousPostsFromDB];

        for (let i = 0; i < count; i++) {
          // Stop if client disconnected
          if (isClosed || request.signal.aborted) {
            break;
          }

          try {
            const post = await generateSinglePostWithGemini(
              fullPrompt,
              examplePosts.slice(0, 20),
              keywords,
              generatedContents,
              characterLimit,
              [],
              generationPrompt || "",
              voiceStylePrompt,
            );

            // Generate image if requested
            let postImageUrl: string | undefined;
            if (generateImages) {
              try {
                postImageUrl = await generateImageWithGemini(
                  imagePrompt ||
                    generationPrompt ||
                    "Modern, clean social media graphic",
                  post.content,
                );
              } catch (e) {
                console.error(`Failed to generate image for post ${i + 1}:`, e);
              }
            }

            await createGeneratedPost(supabase, {
              generation_id: generation.id,
              user_id: user.id,
              title: post.title,
              content: post.content,
              tags: keywords,
              image_url: postImageUrl,
              category_id: categoryId,
            });

            // Track monthly post usage
            await incrementPostCount(supabase, user.id, 1);

            generatedContents.push(post.content);

            // Update progress in DB
            await updatePostGeneration(supabase, generation.id, {
              generated_count: i + 1,
            });

            // Send progress update
            send({
              type: "progress",
              generated_count: i + 1,
              total_count: count,
              post: { title: post.title, content: post.content },
            });
          } catch (e) {
            console.error(`Failed to generate post ${i + 1}:`, e);
            send({
              type: "error",
              message: `Failed to generate post ${i + 1}`,
            });
          }
        }

        // Mark as completed
        await updatePostGeneration(supabase, generation.id, {
          status: "completed",
          generated_count: count,
        });

        send({
          type: "completed",
          generation_id: generation.id,
        });

        closeStream();
      } catch (error) {
        console.error("Generation failed:", error);
        send({ type: "error", message: "Generation failed" });
        closeStream();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
