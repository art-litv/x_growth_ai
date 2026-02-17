import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const topicsParam = request.nextUrl.searchParams.get("topics");
    if (!topicsParam) {
      return NextResponse.json(
        { error: "topics parameter is required" },
        { status: 400 },
      );
    }

    const topicIds = topicsParam.split(",").filter(Boolean);

    const { data: lists, error } = await supabase
      .from("recommended_twitter_lists")
      .select("*")
      .in("topic_id", topicIds)
      .gt("member_count", 0)
      .order("display_order", { ascending: true });

    if (error) {
      console.error("Error fetching recommended lists:", error);
      return NextResponse.json(
        { error: "Failed to fetch recommended lists" },
        { status: 500 },
      );
    }

    return NextResponse.json({ lists: lists || [] });
  } catch (error) {
    console.error("Failed to fetch recommended lists:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommended lists" },
      { status: 500 },
    );
  }
}
