import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getCategories } from "@/lib/supabase/queries/categories";
import { CategoriesPageClient } from "@/components/categories/categories-page-client";

export default async function CategoriesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const categories = await getCategories(supabase, user.id);

  // Get all global keywords for the user
  const { data: keywords } = await supabase
    .from("keywords")
    .select("*")
    .eq("user_id", user.id)
    .order("keyword", { ascending: true });

  return (
    <CategoriesPageClient
      initialCategories={categories}
      globalKeywords={keywords || []}
    />
  );
}
