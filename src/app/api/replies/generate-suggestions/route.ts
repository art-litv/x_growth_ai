import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateReplyToReplySuggestions } from "@/lib/gemini/client";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { replyContent, originalPostContent, authorUsername } =
      await request.json();

    if (!replyContent) {
      return NextResponse.json(
        { error: "Reply content is required" },
        { status: 400 },
      );
    }

    const suggestions = await generateReplyToReplySuggestions(
      replyContent,
      originalPostContent,
      authorUsername,
    );

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Failed to generate reply suggestions:", error);
    return NextResponse.json(
      { error: "Failed to generate suggestions" },
      { status: 500 },
    );
  }
}
