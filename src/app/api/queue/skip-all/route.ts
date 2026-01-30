import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordActivity } from "@/lib/supabase/queries/activities";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get all pending posts before marking them as skipped
    const { data: pendingPosts } = await supabase
      .from("post_queue")
      .select("twitter_post_id")
      .eq("user_id", user.id)
      .eq("status", "pending");

    // Mark all pending posts as skipped
    const { error } = await supabase
      .from("post_queue")
      .update({ status: "skipped" })
      .eq("user_id", user.id)
      .eq("status", "pending");

    if (error) {
      console.error("Error skipping posts:", error);
      return NextResponse.json(
        { error: "Failed to skip posts" },
        { status: 500 },
      );
    }

    // Record skip activity for each skipped post
    if (pendingPosts && pendingPosts.length > 0) {
      for (const post of pendingPosts) {
        await recordActivity(supabase, user.id, "skip", post.twitter_post_id);
      }
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error("Failed to skip all posts:", error);
    return NextResponse.json(
      { error: "Failed to skip posts" },
      { status: 500 },
    );
  }
}
