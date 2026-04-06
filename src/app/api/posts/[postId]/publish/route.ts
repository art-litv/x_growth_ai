import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  MOCK_TWITTER_ACCESS_TOKEN,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

interface RouteParams {
  params: Promise<{ postId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { postId } = await params;
    const {
      content,
      tags,
      twitterPostId: providedTwitterPostId,
    } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);

    // Verify post ownership
    const { data: post } = await supabase
      .from("generated_posts")
      .select("*")
      .eq("id", postId)
      .eq("user_id", user.id)
      .single();

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    // Get user's Twitter access token
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_access_token")
      .eq("id", user.id)
      .single();

    let twitterPostId: string | null = providedTwitterPostId || null;
    let intentUrl: string | null = null;

    // Only post to Twitter if no twitterPostId was provided (already posted via /api/twitter/tweet)
    if (!twitterPostId) {
      if (testUserContext) {
        const twitterClient = createTwitterClient(MOCK_TWITTER_ACCESS_TOKEN);
        const result = await twitterClient.postTweet(content);
        twitterPostId = result.id;
      } else if (userData?.twitter_access_token) {
        // Post via Twitter API
        try {
          const twitterClient = createTwitterClient(
            userData.twitter_access_token,
          );
          const result = await twitterClient.postTweet(content);
          twitterPostId = result.id;
        } catch (twitterError) {
          console.error("Twitter API post failed:", twitterError);
          // Fall back to intent URL
          const encodedText = encodeURIComponent(content);
          intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        }
      } else {
        // No token, use intent URL
        const encodedText = encodeURIComponent(content);
        intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
      }
    }

    // Update post status with twitter_post_id if available
    await updateGeneratedPost(supabase, postId, {
      content,
      tags,
      status: "published",
      published_at: new Date().toISOString(),
      twitter_post_id: twitterPostId,
    });

    // Record activity
    await recordActivity(supabase, user.id, "post_published", postId, tags);

    return NextResponse.json({
      success: true,
      intentUrl,
      twitterPostId,
      postedViaApi: !!twitterPostId,
    });
  } catch (error) {
    console.error("Failed to publish post:", error);
    return NextResponse.json(
      { error: "Failed to publish post" },
      { status: 500 },
    );
  }
}
