import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { TopicsPage as TopicsPageClient } from "@/components/content-sources/topics-page";
import { getCategories } from "@/lib/supabase/queries/categories";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export const dynamic = "force-dynamic";

export default async function TopicsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  // Get categories (topics)
  const categories = await getCategories(supabase, user.id);

  // Get global keywords
  const { data: keywords } = await supabase
    .from("keywords")
    .select("*")
    .eq("user_id", accountUserId)
    .order("keyword", { ascending: true });

  // Get user settings for default tone
  const { data: settings } = await supabase
    .from("user_settings")
    .select("default_tone_of_voice")
    .eq("user_id", accountUserId)
    .single<{ default_tone_of_voice: string | null }>();

  return (
    <TopicsPageClient
      initialCategories={categories}
      keywords={keywords || []}
      defaultToneOfVoice={settings?.default_tone_of_voice || "professional"}
    />
  );
}
