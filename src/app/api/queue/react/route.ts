import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import {
  recordActivity,
  deleteActivity,
} from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, reaction, confirmed } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Handle unlike - rollback activity
    if (reaction === "unlike") {
      await deleteActivity(supabase, user.id, "like", twitterPostId);
      return NextResponse.json({ success: true });
    }

    // Generate intent URL for like/dislike action (only on initial request, not confirmation)
    let intentUrl: string | undefined;
    if ((reaction === "like" || reaction === "dislike") && !confirmed) {
      // Both like and dislike open the tweet URL so user can interact
      intentUrl = `https://twitter.com/intent/like?tweet_id=${twitterPostId}`;
      // Don't update queue yet - wait for confirmation
      return NextResponse.json({ success: true, intentUrl });
    }

    // Update queue status for confirmed likes, dislikes, and skips
    await markPostAsReacted(
      supabase,
      postId,
      reaction === "like" ? "liked" : "skipped"
    );

    // Record activity for confirmed likes, dislikes, and skips
    if (reaction === "like" || reaction === "dislike" || reaction === "skip") {
      // Get post's source_keyword to use as tags (only for likes)
      let tags: string[] = [];
      if (reaction === "like" && postId) {
        const { data: post } = await supabase
          .from("post_queue")
          .select("source_keyword")
          .eq("id", postId)
          .single();

        if (post?.source_keyword) {
          // source_keyword can be comma-separated list of matched keywords
          tags = post.source_keyword
            .split(",")
            .map((t: string) => t.trim().toLowerCase().replace("#", ""))
            .filter(Boolean);
        }
      }
      // Skip counts as dislike for stats purposes
      const activityType = reaction === "skip" ? "dislike" : reaction;
      await recordActivity(
        supabase,
        user.id,
        activityType,
        twitterPostId,
        tags
      );
    }

    return NextResponse.json({ success: true, intentUrl });
  } catch (error) {
    console.error("Failed to react:", error);
    return NextResponse.json(
      { error: "Failed to process reaction" },
      { status: 500 }
    );
  }
}
