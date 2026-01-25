import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { KeywordsPage as KeywordsPageClient } from "@/components/content-sources/keywords-page";

export const dynamic = "force-dynamic";

export default async function KeywordsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get global keywords
  const { data: keywords } = await supabase
    .from("keywords")
    .select("*")
    .eq("user_id", user.id)
    .order("keyword", { ascending: true });

  return <KeywordsPageClient initialKeywords={keywords || []} />;
}
