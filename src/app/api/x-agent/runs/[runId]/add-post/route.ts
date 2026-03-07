import { createClient } from "@/lib/supabase/server";
import { createGeneratedPost } from "@/lib/supabase/queries/posts";
import { NextResponse } from "next/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { runId } = await params;
  const { postId } = await request.json();

  if (!postId) {
    return NextResponse.json(
      { error: "postId is required" },
      { status: 400 },
    );
  }

  // Verify run belongs to user
  const { data: run } = await supabase
    .from("agent_runs")
    .select("id")
    .eq("id", runId)
    .eq("user_id", user.id)
    .single();

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  // Fetch the specific run post
  const { data: runPost } = await supabase
    .from("agent_run_posts")
    .select("*")
    .eq("id", postId)
    .eq("run_id", runId)
    .single();

  if (!runPost) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  if (runPost.added_to_content_machine) {
    return NextResponse.json(
      { error: "Post already added to Content Machine" },
      { status: 400 },
    );
  }

  // Create generated post with scheduled_date so it appears in Content Machine calendar
  const generatedPost = await createGeneratedPost(supabase, {
    user_id: user.id,
    title: runPost.post_title || "Untitled Post",
    content: runPost.post_content,
    scheduled_date: new Date().toISOString(),
    from_agent: true,
  });

  // Update run post
  await supabase
    .from("agent_run_posts")
    .update({
      added_to_content_machine: true,
      generated_post_id: generatedPost.id,
    })
    .eq("id", postId);

  return NextResponse.json({ success: true, generatedPostId: generatedPost.id });
}
