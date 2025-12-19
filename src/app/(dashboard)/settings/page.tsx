import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserWithSettings } from "@/lib/supabase/queries/users";
import { getKeywords } from "@/lib/supabase/queries/keywords";
import { SettingsPageClient } from "@/components/settings/settings-page-client";

export default async function SettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [userData, keywords] = await Promise.all([
    getUserWithSettings(supabase, user.id),
    getKeywords(supabase, user.id),
  ]);

  return (
    <SettingsPageClient initialUser={userData} initialKeywords={keywords} />
  );
}
