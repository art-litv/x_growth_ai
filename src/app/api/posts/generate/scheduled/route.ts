import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  generateSinglePostWithGemini,
  uploadFileToGemini,
} from "@/lib/gemini/client";
import { uploadFileToXAI, deleteFileFromXAI } from "@/lib/ai/xai-tools";
import { getCategory } from "@/lib/supabase/queries/categories";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { incrementPostCount } from "@/lib/plans/limits";
import {
  formatPostGenerationLimitMessage,
  getPostGenerationCapacity,
  hasPostGenerationCapacity,
} from "@/lib/posts/generation-capacity";
import {
  DEFAULT_POST_PROMPT,
  VOICE_STYLES,
} from "@/lib/constants/voice-styles";
import {
  MAX_POST_CONTENT_REGENERATIONS,
  POST_CONTENT_REGEN_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";
import { MOCK_TWITTER_ACCESS_TOKEN } from "@/lib/twitter/test-mode";

interface ScheduledPostRequest {
  id: string;
  categoryId: string;
  categoryName: string;
  scheduledDate: string;
  voiceStyleId?: string;
  authorUsername?: string;
  postDescription?: string;
}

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

      request.signal.addEventListener("abort", () => {
        isClosed = true;
      });

      try {
        const { posts } = (await request.json()) as {
          posts: ScheduledPostRequest[];
        };

        console.log(
          "[generate/scheduled] Received request for",
          posts?.length,
          "posts",
        );

        if (!posts || posts.length === 0) {
          send({ error: "Posts array is required" });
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

        const { data: existingPosts, error: existingPostsError } =
          await supabase
            .from("generated_posts")
            .select("id, title, content_regeneration_count")
            .in(
              "id",
              posts.map((post) => post.id),
            )
            .eq("user_id", user.id);

        if (existingPostsError) {
          send({ error: "Failed to load posts" });
          closeStream();
          return;
        }

        const existingPostMap = new Map(
          (existingPosts || []).map((post) => [post.id, post]),
        );
        const additionalGenerationCount = posts.filter((post) => {
          const existingPost = existingPostMap.get(post.id);
          return existingPost ? Boolean(existingPost.title) : false;
        }).length;

        const capacity = await getPostGenerationCapacity(supabase, user.id);
        if (!hasPostGenerationCapacity(capacity, additionalGenerationCount)) {
          send({
            type: "limit_reached",
            message: formatPostGenerationLimitMessage(
              additionalGenerationCount,
              capacity,
            ),
          });
          closeStream();
          return;
        }

        // Get user's premium status and twitter username
        const { data: userData } = await supabase
          .from("users")
          .select("is_blue_verified, twitter_username, is_test_user")
          .eq("id", user.id)
          .single();

        const bearerToken = process.env.TWITTER_BEARER_TOKEN;
        if (!bearerToken && !userData?.is_test_user) {
          send({ error: "Twitter bearer token not configured" });
          closeStream();
          return;
        }

        const characterLimit = userData?.is_blue_verified ? 25000 : 280;

        // Get user settings for base prompt
        const settings = await getUserSettings(supabase, user.id);
        const basePrompt = settings.post_prompt || DEFAULT_POST_PROMPT;

        send({
          type: "started",
          total_count: posts.length,
        });

        // Cache categories and their example posts
        const categoryCache = new Map<
          string,
          {
            category: Awaited<ReturnType<typeof getCategory>>;
            keywords: string[];
            examplePosts: string[];
            previousPosts: string[];
            documentFiles: { uri: string; mimeType: string }[];
            xaiFileIds: string[];
          }
        >();

        const twitter = createTwitterClient(
          userData?.is_test_user ? MOCK_TWITTER_ACCESS_TOKEN : bearerToken!,
        );

        // Pre-fetch category data and previous posts
        const uniqueCategoryIds = [...new Set(posts.map((p) => p.categoryId))];
        for (const categoryId of uniqueCategoryIds) {
          if (isClosed) break;

          const category = await getCategory(supabase, categoryId);
          const keywords =
            category.category_keywords
              ?.map(
                (ck: { keyword: { keyword: string } }) => ck.keyword?.keyword,
              )
              .filter(Boolean) || [];
          const followers = category.category_followers || [];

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
            `[scheduled] Category ${category.name}: Found ${previousPostsFromDB.length} previous posts`,
          );

          const examplePosts: string[] = [];

          // Fetch trending posts
          const keywordsToFetch = keywords.slice(0, 3);
          for (const keyword of keywordsToFetch) {
            try {
              const twitterPosts = await twitter.getTrendingByKeyword(
                keyword,
                5,
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch (e) {
              console.error(`Failed to fetch trending for ${keyword}:`, e);
            }
          }

          // Fetch follower posts
          const followersToFetch = followers.slice(0, 5);
          for (const follower of followersToFetch) {
            try {
              const twitterPosts = await twitter.getUserTimeline(
                follower.twitter_username,
                2,
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch (e) {
              console.error(
                `Failed to fetch timeline for ${follower.twitter_username}:`,
                e,
              );
            }
          }

          // Fetch and upload category documents
          const documentFiles: { uri: string; mimeType: string }[] = [];
          const xaiIds: string[] = [];
          const { data: categoryDocs } = await supabase
            .from("category_documents")
            .select("file_name, file_type, storage_path")
            .eq("category_id", categoryId);

          if (categoryDocs && categoryDocs.length > 0) {
            console.log(
              `[scheduled] Category ${category.name}: Found ${categoryDocs.length} documents`,
            );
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
                      `[scheduled] Failed to upload ${doc.file_name} to xAI:`,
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
          }

          categoryCache.set(categoryId, {
            category,
            keywords,
            examplePosts,
            previousPosts: previousPostsFromDB,
            documentFiles,
            xaiFileIds: xaiIds,
          });
        }

        send({ type: "status", message: "Generating posts..." });

        // Track generated content per category to avoid duplicates (initialize with DB posts)
        const generatedByCategory = new Map<string, string[]>();
        for (const [catId, cached] of categoryCache.entries()) {
          generatedByCategory.set(catId, [...cached.previousPosts]);
        }

        // Generate posts one by one
        for (let i = 0; i < posts.length; i++) {
          if (isClosed || request.signal.aborted) break;

          const postRequest = posts[i];
          const cached = categoryCache.get(postRequest.categoryId);
          const existingPost = existingPostMap.get(postRequest.id);

          if (!cached) {
            send({
              type: "error",
              index: i,
              message: `Category not found: ${postRequest.categoryId}`,
            });
            continue;
          }

          const { category, keywords, examplePosts } = cached;
          if (!existingPost) {
            send({
              type: "error",
              index: i,
              postId: postRequest.id,
              message: "Post not found",
            });
            continue;
          }

          if (
            (existingPost.content_regeneration_count ?? 0) >=
            MAX_POST_CONTENT_REGENERATIONS
          ) {
            send({
              type: "limit_reached",
              index: i,
              postId: postRequest.id,
              message: POST_CONTENT_REGEN_LIMIT_MESSAGE,
            });
            continue;
          }

          // Build prompt
          let fullPrompt = basePrompt;
          if (category.description) {
            fullPrompt = `Category: ${category.name}\nDescription: ${category.description}\n\n${basePrompt}`;
          }

          // Resolve voice style prompt
          const voiceStyle = postRequest.voiceStyleId
            ? VOICE_STYLES.find((s) => s.id === postRequest.voiceStyleId)
            : null;
          const voiceStylePrompt = voiceStyle?.prompt || "";

          // Get previously generated content for this category
          const previousContent =
            generatedByCategory.get(postRequest.categoryId) || [];

          // Determine which example posts to use based on voice style
          let postsToUse = [...examplePosts];
          let styleInstruction = "";

          // "My Style" — fetch user's own tweets as style examples
          if (
            postRequest.voiceStyleId === "my-style" &&
            userData?.twitter_username
          ) {
            try {
              const myTweets = await twitter.getUserTimeline(
                userData.twitter_username,
                15,
              );
              postsToUse = [
                ...myTweets.map((p) => p.text),
                ...postsToUse,
              ];
              styleInstruction = `\n\nIMPORTANT: Study the writing style, tone, and patterns from posts by @${userData.twitter_username}. Your generated post should closely match their unique voice and style.`;
            } catch (e) {
              console.error(
                `[scheduled] Failed to fetch user timeline for my-style:`,
                e,
              );
            }
          } else if (postRequest.authorUsername) {
            styleInstruction = `\n\nIMPORTANT: Study the writing style, tone, and patterns from posts by @${postRequest.authorUsername}. Your generated post should closely match their unique voice and style.`;
          }

          try {
            console.log(
              `[generate/scheduled] Generating post ${i + 1}/${posts.length} for category ${postRequest.categoryName}`,
            );
            const generatedPost = await generateSinglePostWithGemini(
              fullPrompt + styleInstruction,
              postsToUse.slice(0, 20),
              keywords,
              previousContent,
              characterLimit,
              cached.documentFiles,
              postRequest.postDescription || "",
              voiceStylePrompt,
              cached.xaiFileIds,
            );
            console.log(
              `[generate/scheduled] Generated post ${i + 1}: "${generatedPost.title?.slice(0, 50)}..."`,
            );

            const { data: updatedPosts, error: updateError } = await supabase.rpc(
              "apply_post_content_regeneration",
              {
                p_post_id: postRequest.id,
                p_user_id: user.id,
                p_title: generatedPost.title,
                p_content: generatedPost.content,
                p_tags: keywords,
              },
            );

            if (updateError) {
              console.error(
                "[generate/scheduled] Failed to update post:",
                updateError,
              );
              send({
                type: "error",
                index: i,
                postId: postRequest.id,
                message: "Failed to regenerate post",
              });
              continue;
            }

            const updatedPost = Array.isArray(updatedPosts)
              ? updatedPosts[0]
              : updatedPosts;

            if (!updatedPost) {
              send({
                type: "limit_reached",
                index: i,
                postId: postRequest.id,
                message: POST_CONTENT_REGEN_LIMIT_MESSAGE,
              });
            } else {
              console.log(
                `[generate/scheduled] Updated post ${postRequest.id} in database`,
              );
              // Track monthly post usage only after successful generation
              await incrementPostCount(supabase, user.id, 1);

              // Track generated content
              if (!generatedByCategory.has(postRequest.categoryId)) {
                generatedByCategory.set(postRequest.categoryId, []);
              }
              generatedByCategory
                .get(postRequest.categoryId)!
                .push(generatedPost.content);

              send({
                type: "progress",
                index: i,
                generated_count: i + 1,
                total_count: posts.length,
                post: {
                  id: postRequest.id,
                  title: updatedPost.title,
                  content: updatedPost.content,
                  categoryId: postRequest.categoryId,
                  categoryName: postRequest.categoryName,
                  scheduledDate: postRequest.scheduledDate,
                  contentRegenerationCount:
                    updatedPost.content_regeneration_count ?? 0,
                },
              });
            }
          } catch (e) {
            console.error(`Failed to generate post ${i + 1}:`, e);
            send({
              type: "error",
              index: i,
              message: `Failed to generate post ${i + 1}`,
            });
          }
        }

        // Clean up xAI files after all posts are generated
        for (const [, cached] of categoryCache) {
          for (const fileId of cached.xaiFileIds) {
            deleteFileFromXAI(fileId).catch(() => {});
          }
        }

        send({
          type: "completed",
          total_count: posts.length,
        });

        closeStream();
      } catch (error) {
        console.error("Scheduled generation failed:", error);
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
