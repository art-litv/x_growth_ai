import { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesUpdate } from "@/types/database";

type Client = SupabaseClient<Database>;

export async function getCategories(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("categories")
    .select(
      `
      *,
      category_keywords (
        id,
        keyword:keywords (*)
      ),
      category_followers (*)
    `
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data;
}

export async function getCategory(supabase: Client, categoryId: string) {
  const { data, error } = await supabase
    .from("categories")
    .select(
      `
      *,
      category_keywords (
        id,
        keyword:keywords (*)
      ),
      category_followers (*)
    `
    )
    .eq("id", categoryId)
    .single();

  if (error) throw error;
  return data;
}

export async function createCategory(
  supabase: Client,
  userId: string,
  name: string
) {
  const { data, error } = await supabase
    .from("categories")
    .insert({ user_id: userId, name })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateCategory(
  supabase: Client,
  categoryId: string,
  updates: Pick<TablesUpdate<"categories">, "name">
) {
  const { data, error } = await supabase
    .from("categories")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", categoryId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteCategory(supabase: Client, categoryId: string) {
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId);

  if (error) throw error;
}

export async function addKeywordToCategory(
  supabase: Client,
  categoryId: string,
  keywordId: string
) {
  const { data, error } = await supabase
    .from("category_keywords")
    .insert({ category_id: categoryId, keyword_id: keywordId })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function removeKeywordFromCategory(
  supabase: Client,
  categoryId: string,
  keywordId: string
) {
  const { error } = await supabase
    .from("category_keywords")
    .delete()
    .eq("category_id", categoryId)
    .eq("keyword_id", keywordId);

  if (error) throw error;
}

export async function addFollowerToCategory(
  supabase: Client,
  categoryId: string,
  follower: {
    twitter_user_id: string;
    twitter_username: string;
    twitter_display_name?: string;
    twitter_avatar_url?: string;
  }
) {
  const { data, error } = await supabase
    .from("category_followers")
    .insert({ category_id: categoryId, ...follower })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function removeFollowerFromCategory(
  supabase: Client,
  categoryId: string,
  twitterUserId: string
) {
  const { error } = await supabase
    .from("category_followers")
    .delete()
    .eq("category_id", categoryId)
    .eq("twitter_user_id", twitterUserId);

  if (error) throw error;
}
