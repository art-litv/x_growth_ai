import { SupabaseClient } from "@supabase/supabase-js";
import type { TablesInsert, TablesUpdate } from "@/types/database";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

type Client = SupabaseClient;

export async function getPostQueue(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("post_queue")
    .select("*")
    .eq("user_id", workspaceUserId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("twitter_created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function getQueuedPost(supabase: Client, postId: string) {
  const { data, error } = await supabase
    .from("post_queue")
    .select("*")
    .eq("id", postId)
    .single();

  if (error) throw error;
  return data;
}

export async function addToQueue(
  supabase: Client,
  post: Omit<TablesInsert<"post_queue">, "id" | "created_at" | "status">,
) {
  const { data, error } = await supabase
    .from("post_queue")
    .insert(post)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateQueuedPost(
  supabase: Client,
  postId: string,
  updates: Partial<
    Pick<
      TablesUpdate<"post_queue">,
      "status" | "reply_suggestions" | "email_sent"
    >
  >,
) {
  const { data, error } = await supabase
    .from("post_queue")
    .update(updates)
    .eq("id", postId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function markPostAsReacted(
  supabase: Client,
  postId: string,
  reaction: "liked" | "disliked" | "skipped",
) {
  return updateQueuedPost(supabase, postId, { status: reaction });
}

export async function expireOldPosts(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { error } = await supabase
    .from("post_queue")
    .update({ status: "expired" })
    .eq("user_id", workspaceUserId)
    .eq("status", "pending")
    .lt("expires_at", new Date().toISOString());

  if (error) throw error;
}

export async function getQueueCount(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { count, error } = await supabase
    .from("post_queue")
    .select("*", { count: "exact", head: true })
    .eq("user_id", workspaceUserId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString());

  if (error) throw error;
  return count || 0;
}

export async function markPostAsSeen(
  supabase: Client,
  userId: string,
  twitterPostId: string,
) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { error } = await supabase
    .from("seen_posts")
    .insert({ user_id: workspaceUserId, twitter_post_id: twitterPostId });

  // Ignore duplicate errors
  if (error && !error.message.includes("duplicate")) throw error;
}

export async function getSeenPostIds(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("seen_posts")
    .select("twitter_post_id")
    .eq("user_id", workspaceUserId);

  if (error) throw error;
  return data.map((p) => p.twitter_post_id);
}
