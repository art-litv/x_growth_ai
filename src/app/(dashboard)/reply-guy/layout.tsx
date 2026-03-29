import { Suspense } from "react";
import { ReplyGuyTabs } from "@/components/reply-guy/reply-guy-tabs";
import { ReplyGuyProvider } from "@/components/reply-guy/reply-guy-context";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { RequiredSourcesOverlay } from "@/components/reply-guy/required-sources-overlay";
import { GoalsWarningOverlay } from "@/components/reply-guy/goals-warning-overlay";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export default async function ReplyGuyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const [
    { data: priorities },
    { count: queueCount },
    { count: unansweredCount },
  ] = await Promise.all([
    supabase
      .from("content_source_priorities")
      .select("id, is_enabled")
      .eq("user_id", accountUserId),
    supabase
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", accountUserId)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString()),
    supabase
      .from("post_replies")
      .select("id", { count: "exact", head: true })
      .eq("user_id", accountUserId)
      .or("is_answered.is.null,is_answered.eq.false"),
  ]);

  const hasEnabledSources = priorities?.some((p) => p.is_enabled) ?? false;

  return (
    <ReplyGuyProvider
      initialQueueCount={queueCount ?? 0}
      initialUnansweredCount={unansweredCount ?? 0}
    >
      <div className="relative p-6 space-y-6 max-w-6xl mx-auto h-full">
        <ReplyGuyTabs />
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          }
        >
          {children}
        </Suspense>
        {!hasEnabledSources && <RequiredSourcesOverlay />}
        {hasEnabledSources && <GoalsWarningOverlay />}
      </div>
    </ReplyGuyProvider>
  );
}
