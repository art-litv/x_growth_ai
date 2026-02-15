import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getPostQueue } from "@/lib/supabase/queries/queue";
import { getUser } from "@/lib/supabase/queries/users";
import { RepliesPageClient } from "@/components/replies/replies-page-client";

export default async function RepliesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [queue, userData] = await Promise.all([
    getPostQueue(supabase, user.id),
    getUser(supabase, user.id),
  ]);

  return (
    <RepliesPageClient
      initialQueue={queue}
      userTimezone={userData.timezone || "UTC"}
      activeHoursStart={userData.active_hours_start ?? 9}
      activeHoursEnd={userData.active_hours_end ?? 21}
    />
  );
}
