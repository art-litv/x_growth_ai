import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateImageWithGemini } from "@/lib/gemini/client";
import {
  MAX_POST_AI_IMAGE_GENERATIONS,
  POST_AI_IMAGE_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";

async function resolvePostForImageGeneration(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  postId: string | undefined,
  postContent: string | undefined,
) {
  if (postId) {
    const { data, error } = await supabase
      .from("generated_posts")
      .select("id, ai_image_generation_count")
      .eq("id", postId)
      .eq("user_id", userId)
      .single();

    return { data, error };
  }

  if (!postContent) {
    return {
      data: null,
      error: { message: "Post ID is required" },
    };
  }

  const { data, error } = await supabase
    .from("generated_posts")
    .select("id, ai_image_generation_count")
    .eq("user_id", userId)
    .eq("content", postContent)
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
    const { postId, postContent, prompt, customPrompt } = await request.json();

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

    const { data: post, error: postError } = await resolvePostForImageGeneration(
      supabase,
      user.id,
      postId,
      postContent,
    );

    if (postError || !post) {
      return NextResponse.json(
        { error: postId ? "Post not found" : "Post ID is required" },
        { status: postId ? 404 : 400 },
      );
    }

    if (
      (post.ai_image_generation_count ?? 0) >=
      MAX_POST_AI_IMAGE_GENERATIONS
    ) {
      return NextResponse.json(
        {
          error: POST_AI_IMAGE_LIMIT_MESSAGE,
          code: "AI_IMAGE_LIMIT_REACHED",
        },
        { status: 403 },
      );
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

    const { data: updatedPosts, error: updateError } = await supabase.rpc(
      "apply_post_ai_image_generation",
      {
        p_post_id: post.id,
        p_user_id: user.id,
        p_image_url: imageUrl,
      },
    );

    if (updateError) {
      console.error("[generate-image] Failed to save generated image:", updateError);
      return NextResponse.json(
        { error: "Failed to save generated image" },
        { status: 500 },
      );
    }

    const updatedPost = Array.isArray(updatedPosts)
      ? updatedPosts[0]
      : updatedPosts;

    if (!updatedPost) {
      return NextResponse.json(
        {
          error: POST_AI_IMAGE_LIMIT_MESSAGE,
          code: "AI_IMAGE_LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    return NextResponse.json({
      imageUrl,
      aiImageGenerationCount: updatedPost.ai_image_generation_count ?? 0,
    });
  } catch (error) {
    console.error("Image generation failed:", error);
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 },
    );
  }
}
