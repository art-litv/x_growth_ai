import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AuthorsPage as AuthorsPageClient } from "@/components/content-sources/authors-page";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import {
  getAuthorImportQuota,
  getNextImportQuotaResetDate,
  getPrivateMonthlyImportLimit,
  getPublicMonthlyImportLimit,
} from "@/lib/authors/import-quota";
import { getUserPlan } from "@/lib/plans/limits";

export const dynamic = "force-dynamic";

export default async function AuthorsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);
  const [authorImportQuota, userPlan] = await Promise.all([
    getAuthorImportQuota(supabase, user.id),
    getUserPlan(supabase, user.id),
  ]);
  const privateMonthlyLimit = getPrivateMonthlyImportLimit(
    userPlan.plan,
    userPlan.planLimitsOverride,
  );
  const publicMonthlyLimit = getPublicMonthlyImportLimit(
    userPlan.plan,
    userPlan.planLimitsOverride,
  );

  // Get user's content authors
  const { data: userAuthors } = await supabase
    .from("user_content_authors")
    .select("*")
    .eq("user_id", accountUserId)
    .order("created_at", { ascending: false })
    .returns<
      {
        id: string;
        twitter_user_id: string;
        username: string;
        name: string;
        avatar_url: string | null;
        description: string | null;
        followers_count: number | null;
        profile_url: string | null;
        source: string | null;
        group_id: string | null;
        list_name: string | null;
      }[]
    >();

  // Get user's followed communities
  const { data: userCommunities } = await supabase
    .from("user_communities")
    .select("community_id")
    .eq("user_id", accountUserId)
    .returns<{ community_id: string }[]>();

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
    const { data: authorCommunities } = (await supabase
      .from("recommended_author_communities")
      .select("author_id")
      .in("community_id", communityIds)) as {
      data: { author_id: string }[] | null;
    };

    if (authorCommunities && authorCommunities.length > 0) {
      const authorIds = [
        ...new Set(authorCommunities.map((ac) => ac.author_id)),
      ];
      const { data: authors } = await supabase
        .from("recommended_authors")
        .select(
          "id, twitter_user_id, username, name, avatar_url, description, followers_count, profile_url",
        )
        .in("id", authorIds)
        .gte("followers_count", 10000)
        .returns<
          {
            id: string;
            twitter_user_id: string;
            username: string;
            name: string;
            avatar_url: string | null;
            description: string | null;
            followers_count: number | null;
            profile_url: string | null;
          }[]
        >();
      recommendedAuthors = (authors || []).map((a) => ({
        id: a.id,
        twitter_user_id: a.twitter_user_id,
        username: a.username,
        name: a.name,
        avatar_url: a.avatar_url,
        description: a.description,
        followers_count: a.followers_count ?? 0,
        profile_url: a.profile_url,
      }));
    }
  }

  const mappedUserAuthors = (userAuthors || []).map((a) => ({
    id: a.id,
    twitter_user_id: a.twitter_user_id,
    username: a.username,
    name: a.name,
    avatar_url: a.avatar_url,
    description: a.description,
    followers_count: a.followers_count ?? 0,
    profile_url: a.profile_url,
    source: a.source ?? "manual",
    group_id: a.group_id ?? null,
    list_name: a.list_name ?? null,
  }));

  return (
    <AuthorsPageClient
      initialUserAuthors={mappedUserAuthors}
      recommendedAuthors={recommendedAuthors}
      authorImportQuota={{
        remainingPrivate: Math.max(
          0,
          privateMonthlyLimit - authorImportQuota.privateAuthorsImported,
        ),
        privateMonthlyLimit,
        remainingPublic: Math.max(
          0,
          publicMonthlyLimit - authorImportQuota.publicAuthorsImported,
        ),
        publicMonthlyLimit,
        resetDate: getNextImportQuotaResetDate(
          authorImportQuota.periodStart,
        ).toISOString(),
      }}
    />
  );
}
