import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getPostGenerations } from "@/lib/supabase/queries/posts";
import { getCategories } from "@/lib/supabase/queries/categories";
import { ContentPageClient } from "@/components/content/content-page-client";

export default async function ContentPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [generations, categories] = await Promise.all([
    getPostGenerations(supabase, user.id),
    getCategories(supabase, user.id),
  ]);

  return (
    <ContentPageClient
      initialGenerations={generations}
      categories={categories}
    />
  );
}
