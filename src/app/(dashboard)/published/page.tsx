import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PublishedPageClient } from "@/components/published/published-page-client";

export default async function PublishedPage() {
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
    .select("*")
    .eq("user_id", user.id)
    .order("reply_created_at", { ascending: false });

  if (repliesError) {
    console.error("Error fetching post replies:", repliesError);
  }

  return (
    <PublishedPageClient
      initialPosts={publishedPosts || []}
      initialReplies={postReplies || []}
    />
  );
}
