import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AuthorsPage as AuthorsPageClient } from "@/components/content-sources/authors-page";

export const dynamic = "force-dynamic";

export default async function AuthorsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get user's content authors
  const { data: userAuthors } = await supabase
    .from("user_content_authors")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  // Get user's followed communities
  const { data: userCommunities } = await supabase
    .from("user_communities")
    .select("community_id")
    .eq("user_id", user.id);

  const communityIds = userCommunities?.map((uc) => uc.community_id) || [];
  let recommendedAuthors: {
    id: string;
    twitter_user_id: string;
    username: string;
    name: string;
    avatar_url: string | null;
    description: string | null;
    followers_count: number;
    profile_url: string | null;
  }[] = [];

  if (communityIds.length > 0) {
    const { data: authorCommunities } = await supabase
      .from("recommended_author_communities")
      .select("author_id")
      .in("community_id", communityIds);

    if (authorCommunities && authorCommunities.length > 0) {
      const authorIds = [
        ...new Set(authorCommunities.map((ac) => ac.author_id)),
      ];
      const { data: authors } = await supabase
        .from("recommended_authors")
        .select("*")
        .in("id", authorIds)
        .gte("followers_count", 10000);
      recommendedAuthors = authors || [];
    }
  }

  return (
    <AuthorsPageClient
      initialUserAuthors={userAuthors || []}
      recommendedAuthors={recommendedAuthors}
    />
  );
}
