import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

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

    const prompt = `You are helping a Twitter/X user respond to a reply on their post. Generate 3 different reply options that are:
- Friendly and engaging
- Concise (under 280 characters each)
- Appropriate for Twitter/X
- Varied in tone (one grateful, one informative, one conversational)

Original post: "${originalPostContent || "Not provided"}"

Reply from @${authorUsername}: "${replyContent}"

Generate exactly 3 reply suggestions. Return them as a JSON array of strings, nothing else.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.8,
      max_tokens: 500,
    });

    const responseText = completion.choices[0]?.message?.content || "[]";

    let suggestions: string[] = [];
    try {
      const parsed = JSON.parse(responseText);
      if (Array.isArray(parsed)) {
        suggestions = parsed.slice(0, 3);
      }
    } catch {
      const lines = responseText
        .split("\n")
        .filter((line) => line.trim())
        .slice(0, 3);
      suggestions = lines;
    }

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Failed to generate reply suggestions:", error);
    return NextResponse.json(
      { error: "Failed to generate suggestions" },
      { status: 500 },
    );
  }
}
