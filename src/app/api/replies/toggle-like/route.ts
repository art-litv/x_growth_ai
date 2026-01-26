import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  recordActivity,
  deleteActivity,
} from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { replyId, liked } = await request.json();

    if (!replyId || typeof liked !== "boolean") {
      return NextResponse.json(
        { error: "replyId and liked are required" },
        { status: 400 },
      );
    }

    // Update the is_liked status in database
    const { error } = await supabase
      .from("post_replies")
      .update({ is_liked: liked })
      .eq("id", replyId);

    if (error) {
      console.error("Failed to update like status:", error);
      return NextResponse.json(
        { error: "Failed to update like status" },
        { status: 500 },
      );
    }

    // Record or delete activity based on liked status
    if (liked) {
      await recordActivity(supabase, user.id, "like", replyId);
    } else {
      await deleteActivity(supabase, user.id, "like", replyId);
    }

    return NextResponse.json({ success: true, liked });
  } catch (error) {
    console.error("Failed to toggle like:", error);
    return NextResponse.json(
      { error: "Failed to toggle like" },
      { status: 500 },
    );
  }
}
