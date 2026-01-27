import { Suspense } from "react";
import { ReplyGuyTabs } from "@/components/reply-guy/reply-guy-tabs";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

async function getTabCounts(userId: string) {
  const supabase = await createClient();

  const [queueResult, repliesResult] = await Promise.all([
    supabase
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "pending"),
    supabase
      .from("post_replies")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_answered", false),
  ]);

  return {
    queueCount: queueResult.count ?? 0,
    unansweredCount: repliesResult.count ?? 0,
  };
}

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

  const { queueCount, unansweredCount } = await getTabCounts(user.id);

  return (
    <div className="p-6 space-y-6 max-w-3xl mx-auto">
      <ReplyGuyTabs queueCount={queueCount} unansweredCount={unansweredCount} />
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        {children}
      </Suspense>
    </div>
  );
}
