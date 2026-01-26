import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordActivity } from "@/lib/supabase/queries/activities";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { replyId, activityType } = await request.json();

    if (!replyId || !activityType) {
      return NextResponse.json(
        { error: "replyId and activityType are required" },
        { status: 400 },
      );
    }

    if (activityType !== "like" && activityType !== "comment") {
      return NextResponse.json(
        { error: "Invalid activity type" },
        { status: 400 },
      );
    }

    await recordActivity(supabase, user.id, activityType, replyId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to record activity:", error);
    return NextResponse.json(
      { error: "Failed to record activity" },
      { status: 500 },
    );
  }
}
