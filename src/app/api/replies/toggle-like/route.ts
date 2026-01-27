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

    const { replyId, isLiked } = await request.json();

    if (!replyId || typeof isLiked !== "boolean") {
      return NextResponse.json(
        { error: "replyId and isLiked are required" },
        { status: 400 },
      );
    }

    // Get the current reply to check liked_at for unlike logic
    const { data: currentReply } = (await supabase
      .from("post_replies")
      .select("liked_at")
      .eq("id", replyId)
      .single()) as { data: { liked_at: string | null } | null };

    // Update the is_liked status and liked_at in database
    const updateData = isLiked
      ? { is_liked: true, liked_at: new Date().toISOString() }
      : { is_liked: false, liked_at: null };

    const { error } = await supabase
      .from("post_replies")
      .update(updateData)
      .eq("id", replyId);

    if (error) {
      console.error("Failed to update like status:", error);
      return NextResponse.json(
        { error: "Failed to update like status" },
        { status: 500 },
      );
    }

    // Record or delete activity based on liked status
    if (isLiked) {
      await recordActivity(supabase, user.id, "like", replyId);
    } else {
      // Only delete activity (decrement daily goals) if the like was made today
      if (currentReply?.liked_at) {
        const likedDate = new Date(currentReply.liked_at);
        const today = new Date();
        const isToday =
          likedDate.getFullYear() === today.getFullYear() &&
          likedDate.getMonth() === today.getMonth() &&
          likedDate.getDate() === today.getDate();

        if (isToday) {
          await deleteActivity(supabase, user.id, "like", replyId);
        }
      }
    }

    return NextResponse.json({ success: true, isLiked });
  } catch (error) {
    console.error("Failed to toggle like:", error);
    return NextResponse.json(
      { error: "Failed to toggle like" },
      { status: 500 },
    );
  }
}
