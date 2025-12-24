import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";

interface RouteParams {
  params: Promise<{ postId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { postId } = await params;
    const { content, tags } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify post ownership
    const { data: post } = await supabase
      .from("generated_posts")
      .select("*")
      .eq("id", postId)
      .eq("user_id", user.id)
      .single();

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    // Generate intent URL for posting
    const encodedText = encodeURIComponent(content);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;

    // Update post status
    await updateGeneratedPost(supabase, postId, {
      content,
      tags,
      status: "published",
      published_at: new Date().toISOString(),
    });

    // Record activity
    await recordActivity(supabase, user.id, "post_published", postId, tags);

    return NextResponse.json({ success: true, intentUrl });
  } catch (error) {
    console.error("Failed to publish post:", error);
    return NextResponse.json(
      { error: "Failed to publish post" },
      { status: 500 }
    );
  }
}
