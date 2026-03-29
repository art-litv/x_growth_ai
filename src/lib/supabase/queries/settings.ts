import { SupabaseClient } from "@supabase/supabase-js";
import type { TablesUpdate } from "@/types/database";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

type Client = SupabaseClient;

export async function getUserSettings(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", workspaceUserId)
    .single();

  // If no settings exist, create default settings
  if (error?.code === "PGRST116") {
    const { data: newSettings, error: insertError } = await supabase
      .from("user_settings")
      .insert({ user_id: workspaceUserId })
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
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("user_settings")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("user_id", workspaceUserId)
    .select()
    .single();

  if (error) throw error;
  return data;
}
