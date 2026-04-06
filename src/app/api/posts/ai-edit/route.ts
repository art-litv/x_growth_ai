import { NextResponse } from "next/server";
import { generateText } from "ai";
import { primaryModel, fallbackModel } from "@/lib/ai/models";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_POST_AI_EDITS,
  POST_AI_EDIT_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";

async function resolvePostForAiEdit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  postId: string | undefined,
  content: string | undefined,
) {
  if (postId) {
    const { data, error } = await supabase
      .from("generated_posts")
      .select("id, ai_edit_count")
      .eq("id", postId)
      .eq("user_id", userId)
      .single();

    return { data, error };
  }

  if (!content) {
    return {
      data: null,
      error: { message: "Post ID is required" },
    };
  }

  const { data, error } = await supabase
    .from("generated_posts")
    .select("id, ai_edit_count")
    .eq("user_id", userId)
    .eq("content", content)
    .order("updated_at", { ascending: false })
    .limit(1);

  if (error) {
    return { data: null, error };
  }

  return {
    data: Array.isArray(data) ? data[0] ?? null : null,
    error: null,
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { postId, content, instruction } = await request.json();

    if (!content || !instruction) {
      return NextResponse.json(
        { error: "Content and instruction are required" },
        { status: 400 },
      );
    }

    const { data: post, error: postError } = await resolvePostForAiEdit(
      supabase,
      user.id,
      postId,
      content,
    );

    if (postError || !post) {
      return NextResponse.json(
        { error: postId ? "Post not found" : "Post ID is required" },
        { status: postId ? 404 : 400 },
      );
    }

    if ((post.ai_edit_count ?? 0) >= MAX_POST_AI_EDITS) {
      return NextResponse.json(
        {
          error: POST_AI_EDIT_LIMIT_MESSAGE,
          code: "AI_EDIT_LIMIT_REACHED",
        },
        { status: 403 },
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

    const { data: updatedPosts, error: updateError } = await supabase.rpc(
      "apply_post_ai_edit",
      {
        p_post_id: post.id,
        p_user_id: user.id,
        p_content: modifiedContent,
      },
    );

    if (updateError) {
      console.error("[ai-edit] Failed to save AI-edited content:", updateError);
      return NextResponse.json(
        { error: "Failed to edit content" },
        { status: 500 },
      );
    }

    const updatedPost = Array.isArray(updatedPosts)
      ? updatedPosts[0]
      : updatedPosts;

    if (!updatedPost) {
      return NextResponse.json(
        {
          error: POST_AI_EDIT_LIMIT_MESSAGE,
          code: "AI_EDIT_LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    return NextResponse.json({
      content: modifiedContent,
      aiEditCount: updatedPost.ai_edit_count ?? 0,
    });
  } catch (error) {
    console.error("AI edit error:", error);
    return NextResponse.json(
      { error: "Failed to edit content" },
      { status: 500 },
    );
  }
}
