import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { SinglePostClient } from "@/components/replies/single-post-client";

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

  const { data: post, error } = await supabase
    .from("post_queue")
    .select("*")
    .eq("id", postId)
    .eq("user_id", user.id)
    .single();

  if (error || !post) {
    notFound();
  }

  const isExpired = new Date(post.expires_at) < new Date();
  const settings = await getUserSettings(supabase, user.id);

  return (
    <SinglePostClient
      post={post}
      isExpired={isExpired}
      replySuggestionsCount={settings.reply_suggestions_count || 3}
    />
  );
}
