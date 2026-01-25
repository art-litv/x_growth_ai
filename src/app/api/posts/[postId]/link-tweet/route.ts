import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface RouteParams {
  params: Promise<{ postId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { postId } = await params;
    const { tweetId, tweetUrl } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Extract tweet ID from URL if provided
    let finalTweetId = tweetId;
    if (!finalTweetId && tweetUrl) {
      // Parse tweet ID from URL like https://twitter.com/user/status/123456789
      const match = tweetUrl.match(/status\/(\d+)/);
      if (match) {
        finalTweetId = match[1];
      }
    }

    if (!finalTweetId) {
      return NextResponse.json(
        { error: "Tweet ID or URL is required" },
        { status: 400 },
      );
    }

    // Update the post with the twitter_post_id
    const { error } = await supabase
      .from("generated_posts")
      .update({ twitter_post_id: finalTweetId })
      .eq("id", postId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to link tweet:", error);
      return NextResponse.json(
        { error: "Failed to link tweet" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, tweetId: finalTweetId });
  } catch (error) {
    console.error("Failed to link tweet:", error);
    return NextResponse.json(
      { error: "Failed to link tweet" },
      { status: 500 },
    );
  }
}
