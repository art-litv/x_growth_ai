import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { getQueuedPost } from "@/lib/supabase/queries/queue";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { SinglePostView } from "@/components/replies/single-post-view";

interface PageProps {
  params: Promise<{ postId: string }>;
}

export default async function SinglePostPage({ params }: PageProps) {
  const { postId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const post = await getQueuedPost(supabase, postId).catch(() => null);

  if (!post || post.user_id !== user.id) {
    notFound();
  }

  // Check if expired
  const isExpired = new Date(post.expires_at) < new Date();

  const settings = await getUserSettings(supabase, user.id);

  return (
    <SinglePostView
      post={post}
      isExpired={isExpired}
      replySuggestionsCount={settings.reply_suggestions_count || 3}
    />
  );
}
