import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateImageWithGemini } from "@/lib/gemini/client";

export async function POST(request: Request) {
  try {
    const { postContent, prompt, customPrompt } = await request.json();

    if (!postContent && !customPrompt) {
      return NextResponse.json(
        { error: "Post content or custom prompt is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // If customPrompt provided, use it directly without post content
    const imageUrl = customPrompt
      ? await generateImageWithGemini(customPrompt)
      : await generateImageWithGemini(
          prompt || "Modern, clean social media graphic",
          postContent,
        );

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Failed to generate image" },
        { status: 500 },
      );
    }

    return NextResponse.json({ imageUrl });
  } catch (error) {
    console.error("Image generation failed:", error);
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 },
    );
  }
}
