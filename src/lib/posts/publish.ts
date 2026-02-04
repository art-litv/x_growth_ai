import { SupabaseClient } from "@supabase/supabase-js";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterClient } from "@/lib/twitter/client";

export interface PublishResult {
  success: boolean;
  twitterPostId?: string | null;
  error?: string;
}

export async function publishPost(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  content: string,
  tags: string[] = [],
  imageUrl?: string | null
): Promise<PublishResult> {
  try {
    // Get valid Twitter token (handles refresh if needed)
    const accessToken = await getValidTwitterToken(userId);

    if (!accessToken) {
      return {
        success: false,
        error: "Twitter not connected or token expired",
      };
    }

    // Post to Twitter
    let twitterPostId: string | null = null;
    try {
      const twitterClient = new TwitterClient(accessToken);
      const result = await twitterClient.postTweet(content, imageUrl || undefined);
      twitterPostId = result.id;
    } catch (twitterError) {
      console.error("[publish] Twitter API post failed:", twitterError);
      return {
        success: false,
        error: "Failed to post to Twitter",
      };
    }

    // Update post status
    await updateGeneratedPost(supabase, postId, {
      content,
      tags,
      status: "published",
      published_at: new Date().toISOString(),
      twitter_post_id: twitterPostId,
    });

    // Record activity
    await recordActivity(supabase, userId, "post_published", postId, tags);

    return {
      success: true,
      twitterPostId,
    };
  } catch (error) {
    console.error("[publish] Failed to publish post:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
