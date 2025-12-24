import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, reply } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Generate intent URL for reply
    const encodedText = encodeURIComponent(reply);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}&in_reply_to=${twitterPostId}`;

    // Update queue status
    await markPostAsReacted(supabase, postId, "liked");

    // Record activity
    await recordActivity(supabase, user.id, "comment", twitterPostId);

    return NextResponse.json({ success: true, intentUrl });
  } catch (error) {
    console.error("Failed to reply:", error);
    return NextResponse.json(
      { error: "Failed to process reply" },
      { status: 500 }
    );
  }
}
