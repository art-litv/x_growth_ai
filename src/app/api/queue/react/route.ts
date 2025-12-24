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

    // Record activity for confirmed likes and dislikes (not skips)
    if ((reaction === "like" || reaction === "dislike") && confirmed) {
      await recordActivity(supabase, user.id, reaction, twitterPostId);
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
