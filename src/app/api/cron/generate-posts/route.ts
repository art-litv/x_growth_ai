import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { generateSinglePostWithGemini } from "@/lib/gemini/client";
import { createTwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const apiKey = process.env.TWITTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Twitter API key not configured" },
      { status: 500 }
    );
  }

  let postIds: string[] = [];
  try {
    const body = await request.json();
    postIds = body.postIds || [];
  } catch {}

  try {
    let pendingPosts;
    if (postIds.length > 0) {
      const { data, error } = await supabase
        .from("generated_posts")
        .select("id, user_id, category_id, scheduled_date")
        .in("id", postIds);
      if (error) throw error;
      pendingPosts = data;
    } else {
      const { data, error } = await supabase
        .from("generated_posts")
        .select("id, user_id, category_id, scheduled_date")
        .eq("status", "draft")
        .or("title.is.null,title.eq.")
        .limit(50);
      if (error) throw error;
      pendingPosts = data;
    }

    if (!pendingPosts || pendingPosts.length === 0) {
      return NextResponse.json({
        message: "No posts to generate",
        generated: 0,
      });
    }

    const twitter = createTwitterClient(apiKey);
    let generatedCount = 0;

    const categoryCache = new Map<
      string,
      {
        keywords: string[];
        examplePosts: string[];
        description: string;
        name: string;
      }
    >();

    for (const post of pendingPosts) {
      try {
        if (!post.category_id) {
          continue;
        }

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
            `
            )
            .eq("id", post.category_id)
            .single();

          if (!category) {
            continue;
          }

          const keywords =
            (category.category_keywords
              ?.map((ck) => ck.keyword?.keyword)
              .filter(Boolean) as string[]) || [];

          const examplePosts: string[] = [];

          for (const keyword of keywords.slice(0, 3)) {
            try {
              const twitterPosts = await twitter.getTrendingByKeyword(
                keyword,
                5
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch {}
          }

          const followers = category.category_followers || [];
          for (const follower of followers.slice(0, 3)) {
            try {
              const twitterPosts = await twitter.getUserTimeline(
                follower.twitter_username,
                2
              );
              examplePosts.push(...twitterPosts.map((p) => p.text));
            } catch {}
          }

          categoryData = {
            keywords,
            examplePosts,
            description: category.description || "",
            name: category.name,
          };
          categoryCache.set(post.category_id, categoryData);
        }

        const { data: settings } = await supabase
          .from("user_settings")
          .select("post_prompt")
          .eq("user_id", post.user_id)
          .single();

        const basePrompt = settings?.post_prompt || "";

        const { data: userData } = await supabase
          .from("users")
          .select("is_blue_verified")
          .eq("id", post.user_id)
          .single();

        const characterLimit = userData?.is_blue_verified ? 25000 : 280;

        let fullPrompt = basePrompt;
        if (categoryData.description) {
          fullPrompt = `Category: ${categoryData.name}\nDescription: ${categoryData.description}\n\n${basePrompt}`;
        }

        // Generate the post
        const generatedPost = await generateSinglePostWithGemini(
          fullPrompt,
          categoryData.examplePosts.slice(0, 20),
          categoryData.keywords,
          [], // No previous content tracking in cron
          characterLimit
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
            updateError
          );
        } else {
          console.log(
            `[generate-posts] Generated post ${post.id}: "${generatedPost.title?.slice(0, 50)}..."`
          );
          generatedCount++;
        }
      } catch (e) {
        console.error(`[generate-posts] Error generating post ${post.id}:`, e);
      }
    }

    return NextResponse.json({
      message: "Generation complete",
      generated: generatedCount,
      total: pendingPosts.length,
    });
  } catch (error) {
    console.error("[generate-posts] Cron job error:", error);
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }
}
