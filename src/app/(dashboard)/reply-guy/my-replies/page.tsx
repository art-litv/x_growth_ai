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

  const { data: postReplies, error: repliesError } = await supabase
    .from("post_replies")
    .select("*, generated_posts!inner(id, content, title, twitter_post_id, published_at)")
    .eq("user_id", user.id)
    .order("reply_created_at", { ascending: false });

  if (repliesError) {
    console.error("Error fetching post replies:", repliesError);
  }

  return (
    <MyRepliesClient
      initialReplies={postReplies || []}
      twitterCharacterLimit={userData.twitter_character_limit || 280}
    />
  );
}
