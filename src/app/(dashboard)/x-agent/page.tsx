import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { XAgentPageClient } from "@/components/x-agent/x-agent-page-client";
import { parseAgentSettingsMeta } from "@/lib/x-agent/agent-settings-meta";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import {
  getEffectiveLimits,
  getUserPlan,
  hasActiveSubscription,
  isLimitedFreeTrial,
} from "@/lib/plans/limits";

export const dynamic = "force-dynamic";

export default async function XAgentPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userPlan = await getUserPlan(supabase, user.id);
  const effectiveLimits = getEffectiveLimits(
    userPlan.plan,
    userPlan.planLimitsOverride,
  );
  const trialLimited =
    userPlan.plan === "max" &&
    isLimitedFreeTrial(
      userPlan.subscriptionStatus,
      userPlan.planLimitsOverride,
    );

  if (
    !hasActiveSubscription(userPlan.subscriptionStatus) ||
    (!effectiveLimits.allowAgenticResearch && !trialLimited)
  ) {
    redirect("/");
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin, timezone")
    .eq("id", accountUserId)
    .single();
  const isAdmin = userData?.is_admin ?? false;
  const timezone = userData?.timezone || "UTC";

  // Fetch data groups with source counts
  const { data: rawGroups } = await supabase
    .from("agent_data_groups")
    .select("*, agent_data_sources(id)")
    .eq("user_id", accountUserId)
    .order("created_at", { ascending: false });

  const groups = (rawGroups || []).map((g) => ({
    id: g.id,
    name: g.name,
    description: g.description,
    source_count: g.agent_data_sources?.length || 0,
  }));

  // Fetch or create default agent settings
  const { data: existingSettings } = await supabase
    .from("agent_settings")
    .select("*")
    .eq("user_id", accountUserId)
    .single();

  let settings = existingSettings;
  if (!settings) {
    const { data: newSettings } = await supabase
      .from("agent_settings")
      .insert({ user_id: accountUserId })
      .select()
      .single();
    settings = newSettings;
  }

  const parsedSettings = parseAgentSettingsMeta(settings?.general_prompt);

  // Fetch recent agent runs with posts
  const { data: rawRuns } = await supabase
    .from("agent_runs")
    .select(
      `
      id,
      status,
      prompt,
      research_result,
      research_sources,
      research_thinking_steps,
      research_thinking_step_sources,
      error_message,
      created_at,
      completed_at,
      agent_run_posts (
        id,
        post_title,
        post_content,
        added_to_content_machine,
        generated_post_id,
        created_at
      )
    `,
    )
    .eq("user_id", accountUserId)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <XAgentPageClient
      isAdmin={isAdmin}
      userTimezone={timezone}
      trialLimited={trialLimited}
      trialEndsAt={userPlan.subscriptionPeriodEnd}
      initialGroups={groups}
      initialSettings={{
        id: settings?.id || "",
        auto_add_to_content_machine:
          settings?.auto_add_to_content_machine || false,
        voice_style_id: settings?.voice_style_id || null,
        general_prompt: parsedSettings.generalPrompt,
        daily_schedule_enabled: parsedSettings.dailyScheduleEnabled,
        daily_schedule_time: parsedSettings.dailyScheduleTime,
      }}
      initialRuns={(rawRuns || []).map((r) => ({
        id: r.id,
        status: r.status as "running" | "completed" | "failed",
        prompt: r.prompt,
        research_result: r.research_result,
        research_sources: (r.research_sources as string[]) || [],
        research_thinking_steps: (r.research_thinking_steps as string[]) || [],
        research_thinking_step_sources:
          (r.research_thinking_step_sources as {
            url: string;
            title: string;
          }[][]) || [],
        error_message: r.error_message,
        created_at: r.created_at,
        completed_at: r.completed_at,
        agent_run_posts: (r.agent_run_posts || []).map(
          (p: {
            id: string;
            post_title: string;
            post_content: string;
            added_to_content_machine: boolean;
            generated_post_id: string | null;
            created_at: string;
          }) => ({
            id: p.id,
            post_title: p.post_title,
            post_content: p.post_content,
            added_to_content_machine: p.added_to_content_machine,
            generated_post_id: p.generated_post_id,
            created_at: p.created_at,
          }),
        ),
      }))}
    />
  );
}
