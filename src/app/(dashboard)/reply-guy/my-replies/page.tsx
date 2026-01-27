import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { MyRepliesClient } from "@/components/reply-guy/my-replies-client";

export default async function MyRepliesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: publishedPosts, error: postsError } = await supabase
    .from("generated_posts")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (postsError) {
    console.error("Error fetching published posts:", postsError);
  }

  const { data: postReplies, error: repliesError } = await supabase
    .from("post_replies")
    .select("*, is_liked, liked_at")
    .eq("user_id", user.id)
    .order("reply_created_at", { ascending: false });

  if (repliesError) {
    console.error("Error fetching post replies:", repliesError);
  }

  return (
    <MyRepliesClient
      initialPosts={publishedPosts || []}
      initialReplies={postReplies || []}
    />
  );
}
