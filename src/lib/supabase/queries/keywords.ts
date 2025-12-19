import { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export async function getKeywords(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("keywords")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data;
}

export async function addKeyword(
  supabase: Client,
  userId: string,
  keyword: string
) {
  const { data, error } = await supabase
    .from("keywords")
    .insert({ user_id: userId, keyword: keyword.toLowerCase().trim() })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function addKeywords(
  supabase: Client,
  userId: string,
  keywords: string[]
) {
  const keywordRecords = keywords.map((keyword) => ({
    user_id: userId,
    keyword: keyword.toLowerCase().trim(),
  }));

  const { data, error } = await supabase
    .from("keywords")
    .upsert(keywordRecords, { onConflict: "user_id,keyword" })
    .select();

  if (error) throw error;
  return data;
}

export async function deleteKeyword(supabase: Client, keywordId: string) {
  const { error } = await supabase
    .from("keywords")
    .delete()
    .eq("id", keywordId);

  if (error) throw error;
}
