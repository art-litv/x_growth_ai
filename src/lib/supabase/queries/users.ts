import { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesUpdate } from "@/types/database";

type Client = SupabaseClient<Database>;

export async function getUser(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", userId)
    .single();

  if (error) throw error;
  return data;
}

export async function updateUser(
  supabase: Client,
  userId: string,
  updates: TablesUpdate<"users">
) {
  const { data, error } = await supabase
    .from("users")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function completeOnboarding(supabase: Client, userId: string) {
  return updateUser(supabase, userId, { onboarding_completed: true });
}

export async function getUserWithSettings(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("users")
    .select(
      `
      *,
      user_settings (*)
    `
    )
    .eq("id", userId)
    .single();

  if (error) throw error;
  return data;
}
