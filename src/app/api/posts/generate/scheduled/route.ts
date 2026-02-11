import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  generateSinglePostWithGemini,
  uploadFileToGemini,
} from "@/lib/gemini/client";
import { getCategory } from "@/lib/supabase/queries/categories";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { incrementPostCount } from "@/lib/plans/limits";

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

        const bearerToken = process.env.TWITTER_BEARER_TOKEN;
        if (!bearerToken) {
          send({ error: "Twitter bearer token not configured" });
          closeStream();
          return;
        }

        // Get user's premium status
        const { data: userData } = await supabase
          .from("users")
          .select("is_blue_verified")
          .eq("id", user.id)
          .single();

        const characterLimit = userData?.is_blue_verified ? 25000 : 280;

        // Get user settings for base prompt
        const settings = await getUserSettings(supabase, user.id);
        const basePrompt = settings.post_prompt || "";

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
          }
        >();

        const twitter = createTwitterClient(bearerToken);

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

          // Fetch and upload category documents to Gemini
          const documentFiles: { uri: string; mimeType: string }[] = [];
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

          if (!cached) {
            send({
              type: "error",
              index: i,
              message: `Category not found: ${postRequest.categoryId}`,
            });
            continue;
          }

          const { category, keywords, examplePosts } = cached;

          // Build prompt
          let fullPrompt = basePrompt;
          if (category.description) {
            fullPrompt = `Category: ${category.name}\nDescription: ${category.description}\n\n${basePrompt}`;
          }

          // Add post description if provided
          if (postRequest.postDescription) {
            fullPrompt += `\n\nSpecific instructions for this post: ${postRequest.postDescription}`;
          }

          // Get previously generated content for this category
          const previousContent =
            generatedByCategory.get(postRequest.categoryId) || [];

          // Determine which example posts to use based on voice style
          let postsToUse = examplePosts;
          let styleInstruction = "";

          // Fetch author posts if authorUsername is provided
          if (postRequest.authorUsername) {
            try {
              const authorPosts = await twitter.getUserTimeline(
                postRequest.authorUsername,
                20,
              );
              const authorPostTexts = authorPosts
                .filter(
                  (t: { text: string }) =>
                    !t.text.startsWith("RT @") && !t.text.startsWith("@"),
                )
                .map((t: { text: string }) => t.text);

              if (authorPostTexts.length > 0) {
                postsToUse = authorPostTexts;
                styleInstruction = `\n\nIMPORTANT: These are posts from @${postRequest.authorUsername}. Study their unique writing style, voice patterns, vocabulary, sentence structure, and typical topics. Your generated post MUST closely mimic their distinctive style while creating original content.`;
                console.log(
                  `[generate/scheduled] Fetched ${authorPostTexts.length} posts from author @${postRequest.authorUsername}`,
                );
              }
            } catch (e) {
              console.error(
                "[generate/scheduled] Failed to fetch author posts:",
                e,
              );
            }
          }

          try {
            console.log(
              `[generate/scheduled] Generating post ${i + 1}/${posts.length} for category ${postRequest.categoryName}`,
            );
            const post = await generateSinglePostWithGemini(
              fullPrompt + styleInstruction,
              postsToUse.slice(0, 20),
              keywords,
              previousContent,
              characterLimit,
              cached.documentFiles,
            );
            console.log(
              `[generate/scheduled] Generated post ${i + 1}: "${post.title?.slice(0, 50)}..."`,
            );

            // Update existing post in database
            const { error: updateError } = await supabase
              .from("generated_posts")
              .update({
                title: post.title,
                content: post.content,
                tags: keywords,
                status: "draft",
              })
              .eq("id", postRequest.id);

            if (updateError) {
              console.error(
                "[generate/scheduled] Failed to update post:",
                updateError,
              );
            } else {
              console.log(
                `[generate/scheduled] Updated post ${postRequest.id} in database`,
              );
              // Track monthly post usage only after successful generation
              await incrementPostCount(supabase, user.id, 1);
            }

            // Track generated content
            if (!generatedByCategory.has(postRequest.categoryId)) {
              generatedByCategory.set(postRequest.categoryId, []);
            }
            generatedByCategory.get(postRequest.categoryId)!.push(post.content);

            send({
              type: "progress",
              index: i,
              generated_count: i + 1,
              total_count: posts.length,
              post: {
                id: postRequest.id,
                title: post.title,
                content: post.content,
                categoryId: postRequest.categoryId,
                categoryName: postRequest.categoryName,
                scheduledDate: postRequest.scheduledDate,
              },
            });
          } catch (e) {
            console.error(`Failed to generate post ${i + 1}:`, e);
            send({
              type: "error",
              index: i,
              message: `Failed to generate post ${i + 1}`,
            });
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
