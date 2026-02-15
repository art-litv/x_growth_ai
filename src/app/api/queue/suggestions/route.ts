import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  generateReplySuggestions,
  generateSingleReplySuggestion,
} from "@/lib/gemini/client";
import { getUserSettings } from "@/lib/supabase/queries/settings";

export async function POST(request: Request) {
  try {
    const { postContent, authorUsername, imageUrls, style } =
      await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's custom reply prompt
    const settings = await getUserSettings(supabase, user.id);
    const customPrompt = settings.reply_prompt || "";

    // Single style regeneration
    if (style) {
      const reply = await generateSingleReplySuggestion(
        customPrompt,
        postContent,
        authorUsername,
        style,
        imageUrls,
      );
      return NextResponse.json({ suggestion: { style, reply } });
    }

    const suggestions = await generateReplySuggestions(
      customPrompt,
      postContent,
      authorUsername,
      imageUrls,
    );

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Failed to generate suggestions:", error);
    return NextResponse.json(
      { error: "Failed to generate suggestions" },
      { status: 500 },
    );
  }
}
