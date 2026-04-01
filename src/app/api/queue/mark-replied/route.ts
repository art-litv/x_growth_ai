import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, alsoLiked } = await request.json();

    if (!postId || !twitterPostId) {
      return NextResponse.json(
        { error: "Post ID and Twitter post ID are required" },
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

    await markPostAsReacted(supabase, postId, "liked");
    await recordActivity(supabase, user.id, "comment", twitterPostId);

    if (alsoLiked) {
      await recordActivity(supabase, user.id, "like", twitterPostId);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to mark post as replied:", error);
    return NextResponse.json(
      { error: "Failed to update replied post" },
      { status: 500 },
    );
  }
}
