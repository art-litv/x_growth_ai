import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, reaction } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (reaction !== "skip" && reaction !== "dislike") {
      return NextResponse.json(
        { error: "Only skip reactions are supported" },
        { status: 400 },
      );
    }

    // Update queue status
    await markPostAsReacted(supabase, postId, "skipped");
    await recordActivity(supabase, user.id, "skip", twitterPostId, []);

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Failed to react:", error);
    return NextResponse.json(
      { error: "Failed to process reaction" },
      { status: 500 },
    );
  }
}
