import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import { generatePosts } from "@/lib/openai/client";
import {
  createPostGeneration,
  updatePostGeneration,
  createGeneratedPost,
} from "@/lib/supabase/queries/posts";
import { getCategory } from "@/lib/supabase/queries/categories";
import { getUserSettings } from "@/lib/supabase/queries/settings";

export async function POST(request: Request) {
  try {
    const { categoryId, count } = await request.json();

    if (!categoryId || !count) {
      return NextResponse.json(
        { error: "Category ID and count are required" },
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

    const bearerToken = process.env.TWITTER_BEARER_TOKEN;
    if (!bearerToken) {
      return NextResponse.json(
        { error: "Twitter bearer token not configured" },
        { status: 500 },
      );
    }

    // Create generation record
    const generation = await createPostGeneration(supabase, {
      user_id: user.id,
      category_id: categoryId,
      total_count: count,
    });

    // Start async generation process
    generatePostsAsync(generation.id, user.id, categoryId, count, bearerToken);

    return NextResponse.json(generation);
  } catch (error) {
    console.error("Failed to start generation:", error);
    return NextResponse.json(
      { error: "Failed to start generation" },
      { status: 500 },
    );
  }
}

async function generatePostsAsync(
  generationId: string,
  userId: string,
  categoryId: string,
  count: number,
  bearerToken: string,
) {
  const supabase = await createClient();

  try {
    // Update status to generating
    await updatePostGeneration(supabase, generationId, {
      status: "generating",
    });

    // Get category with keywords and followers
    const category = await getCategory(supabase, categoryId);
    const keywords =
      category.category_keywords
        ?.map((ck: { keyword: { keyword: string } }) => ck.keyword?.keyword)
        .filter(Boolean) || [];
    const followers = category.category_followers || [];

    // Get user settings for prompt
    const settings = await getUserSettings(supabase, userId);
    const customPrompt = settings.post_prompt || "";

    // Fetch recent posts for this category to avoid duplicate topics
    const { data: recentPosts } = await supabase
      .from("generated_posts")
      .select("content")
      .eq("user_id", userId)
      .eq("category_id", categoryId)
      .order("created_at", { ascending: false })
      .limit(20);

    let previousPostContents = recentPosts?.map((p) => p.content) || [];

    // If no category-specific posts found, fetch ALL recent posts as fallback
    if (previousPostContents.length === 0) {
      const { data: allRecentPosts } = await supabase
        .from("generated_posts")
        .select("content")
        .eq("user_id", userId)
        .not("content", "eq", "")
        .order("created_at", { ascending: false })
        .limit(30);
      previousPostContents = allRecentPosts?.map((p) => p.content) || [];
    }
    console.log(
      `[generate] Found ${previousPostContents.length} previous posts to avoid duplicates`,
    );

    // Fetch example posts from Twitter
    const twitter = createTwitterClient(bearerToken);
    const examplePosts: string[] = [];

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

    // Generate posts with OpenAI (pass previous posts to avoid duplicate topics)
    const generatedPosts = await generatePosts(
      customPrompt,
      examplePosts.slice(0, 20),
      count,
      keywords,
      previousPostContents,
    );

    // Save generated posts
    for (let i = 0; i < generatedPosts.length; i++) {
      const post = generatedPosts[i];
      await createGeneratedPost(supabase, {
        generation_id: generationId,
        user_id: userId,
        title: post.title,
        content: post.content,
        tags: keywords,
        category_id: categoryId,
      });

      // Update progress
      await updatePostGeneration(supabase, generationId, {
        generated_count: i + 1,
      });
    }

    // Mark as completed
    await updatePostGeneration(supabase, generationId, {
      status: "completed",
      generated_count: generatedPosts.length,
    });
  } catch (error) {
    console.error("Generation failed:", error);
    await updatePostGeneration(supabase, generationId, { status: "failed" });
  }
}
