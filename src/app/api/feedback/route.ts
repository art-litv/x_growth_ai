import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { type, title, description, pageUrl, userAgent } = body;

    if (!type || !title?.trim()) {
      return NextResponse.json(
        { error: "Type and title are required" },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("feedback")
      .insert({
        user_id: user.id,
        type,
        title: title.trim(),
        description: description?.trim() || null,
        page_url: pageUrl || null,
        user_agent: userAgent || null,
      })
      .select("id")
      .single();

    if (error) {
      console.error("[feedback] Insert error:", error);
      return NextResponse.json(
        { error: "Failed to submit feedback" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, id: data.id });
  } catch (err) {
    console.error("[feedback] Error:", err);
    return NextResponse.json(
      { error: "Failed to submit feedback" },
      { status: 500 },
    );
  }
}
