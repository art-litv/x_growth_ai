import { NextResponse } from "next/server";
import { generateText } from "ai";
import { primaryModel, fallbackModel } from "@/lib/ai/models";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { content, instruction } = await request.json();

    if (!content || !instruction) {
      return NextResponse.json(
        { error: "Content and instruction are required" },
        { status: 400 },
      );
    }

    const systemPrompt = `You are an expert social media content editor. Your task is to modify the given post content based on the user's instruction while maintaining the core message and keeping it suitable for X/Twitter.

Rules:
- Keep the post under 280 characters unless the instruction specifically asks for longer content
- Maintain the original intent and key information
- Apply the requested changes precisely
- Return ONLY the modified content, nothing else - no quotes, no explanations, just the raw text`;

    const userPrompt = `Original post:
"${content}"

Instruction: ${instruction}

Return ONLY the modified post content:`;

    let result;
    try {
      console.log(`[ai-edit] running ${primaryModel.modelId}`);
      result = await generateText({
        model: primaryModel,
        system: systemPrompt,
        prompt: userPrompt,
      });
    } catch {
      console.log(
        `[ai-edit] ${primaryModel.modelId} failed, falling back to ${fallbackModel.modelId}`,
      );
      result = await generateText({
        model: fallbackModel,
        system: systemPrompt,
        prompt: userPrompt,
      });
    }

    let modifiedContent = result.text?.trim() || content;

    // Remove surrounding quotes if present
    if (
      (modifiedContent.startsWith('"') && modifiedContent.endsWith('"')) ||
      (modifiedContent.startsWith("'") && modifiedContent.endsWith("'"))
    ) {
      modifiedContent = modifiedContent.slice(1, -1);
    }

    return NextResponse.json({ content: modifiedContent });
  } catch (error) {
    console.error("AI edit error:", error);
    return NextResponse.json(
      { error: "Failed to edit content" },
      { status: 500 },
    );
  }
}
