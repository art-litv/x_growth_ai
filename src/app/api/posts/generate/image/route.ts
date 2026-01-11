import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateImageWithGemini } from "@/lib/gemini/client";

export async function POST(request: Request) {
  try {
    const { postContent, prompt } = await request.json();

    if (!postContent) {
      return NextResponse.json(
        { error: "Post content is required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const imageUrl = await generateImageWithGemini(
      prompt || "Modern, clean social media graphic",
      postContent
    );

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Failed to generate image" },
        { status: 500 }
      );
    }

    return NextResponse.json({ imageUrl });
  } catch (error) {
    console.error("Image generation failed:", error);
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 }
    );
  }
}
