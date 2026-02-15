import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { MyRepliesClient } from "@/components/reply-guy/my-replies-client";
import { getUser } from "@/lib/supabase/queries/users";

export default async function MyRepliesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userData = await getUser(supabase, user.id);

  const { data: publishedPosts, error: postsError } = await supabase
    .from("generated_posts")
    .select("*")
    .eq("user_id", user.id)
    .not("twitter_post_id", "is", null)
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
    <MyRepliesClient
      initialPosts={publishedPosts || []}
      initialReplies={postReplies || []}
      twitterCharacterLimit={userData.twitter_character_limit || 280}
    />
  );
}
