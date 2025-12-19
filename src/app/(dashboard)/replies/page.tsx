import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getPostQueue } from "@/lib/supabase/queries/queue";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { RepliesPageClient } from "@/components/replies/replies-page-client";

export default async function RepliesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [queue, settings] = await Promise.all([
    getPostQueue(supabase, user.id),
    getUserSettings(supabase, user.id),
  ]);

  return (
    <RepliesPageClient
      initialQueue={queue}
      replySuggestionsCount={settings.reply_suggestions_count || 3}
    />
  );
}
