import { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesUpdate } from "@/types/database";

type Client = SupabaseClient<Database>;

export async function getUserSettings(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .single();

  // If no settings exist, create default settings
  if (error?.code === "PGRST116") {
    const { data: newSettings, error: insertError } = await supabase
      .from("user_settings")
      .insert({ user_id: userId })
      .select()
      .single();

    if (insertError) throw insertError;
    return newSettings;
  }

  if (error) throw error;
  return data;
}

export async function updateUserSettings(
  supabase: Client,
  userId: string,
  updates: Omit<TablesUpdate<"user_settings">, "id" | "user_id">
) {
  const { data, error } = await supabase
    .from("user_settings")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}
