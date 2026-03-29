import { SupabaseClient } from "@supabase/supabase-js";
import type { TablesUpdate } from "@/types/database";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

type Client = SupabaseClient;

export async function getUser(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", workspaceUserId)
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
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("users")
    .select(
      `
      *,
      user_settings (*)
    `
    )
    .eq("id", workspaceUserId)
    .single();

  if (error) throw error;
  return data;
}
