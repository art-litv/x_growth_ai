import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error("Failed to skip all posts:", error);
    return NextResponse.json(
      { error: "Failed to skip posts" },
      { status: 500 }
    );
  }
}
