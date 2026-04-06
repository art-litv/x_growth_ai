import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterApi } from "twitter-api-v2";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
  countAuthorGroups,
} from "@/lib/plans/limits";
import {
  getMockListMembers,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    const body = await request.json();
    const { twitterListId, name } = body as {
      twitterListId: string;
      name: string;
    };

    if (!twitterListId || !name?.trim()) {
      return NextResponse.json(
        { error: "twitterListId and name are required" },
        { status: 400 },
      );
    }

    // Check if this public list is already added
    const { data: existing } = await supabase
      .from("author_groups")
      .select("id")
      .eq("user_id", user.id)
      .eq("twitter_list_id", twitterListId)
      .eq("is_public_reference", true)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "This public list is already added" },
        { status: 409 },
      );
    }

    // Enforce author group limit (counts all group types)
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = userPlan.isAdmin
      ? ADMIN_LIMITS
      : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to add another.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Get user's Twitter token to fetch list members
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    // Insert author_groups row as a public reference
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: twitterListId,
        is_public_reference: true,
        twitter_list_is_own: false,
      })
      .select()
      .single();

    if (groupError) {
      console.error("[add-public-list] Failed to create group:", groupError);
      return NextResponse.json(
        { error: "Failed to add public list" },
        { status: 500 },
      );
    }

    // Fetch members from the public list — no author limit enforced
    const allMembers = testUserContext
      ? getMockListMembers(twitterListId)
      : await (async () => {
          const client = new TwitterApi(accessToken);
          const membersToReturn: Array<{
            id: string;
            username: string;
            name: string;
            avatar_url: string | null;
            description: string | null;
            followers_count: number;
          }> = [];

          try {
            const members = await client.v2.listMembers(twitterListId, {
              "user.fields": [
                "profile_image_url",
                "description",
                "public_metrics",
                "username",
              ],
              max_results: 100,
            });

            for (const member of members.data?.data || []) {
              membersToReturn.push({
                id: member.id,
                username: member.username,
                name: member.name,
                avatar_url: member.profile_image_url || null,
                description: member.description || null,
                followers_count: member.public_metrics?.followers_count || 0,
              });
            }
          } catch (e) {
            console.error("[add-public-list] Failed to fetch list members:", e);
          }

          return membersToReturn;
        })();

    // Store members in user_content_authors — no maxAuthors limit
    let authorsAdded = 0;
    if (allMembers.length > 0) {
      const authorsToInsert = allMembers.map((m) => ({
        user_id: user.id,
        twitter_user_id: m.id || "",
        username: m.username || "",
        name: m.name || "",
        avatar_url: m.avatar_url || null,
        description: m.description || null,
        followers_count: m.followers_count || 0,
        profile_url: `https://twitter.com/${m.username}`,
        source: "list_import",
        group_id: group.id,
        list_name: name.trim(),
      }));

      const { data: upserted, error: upsertError } = await supabase
        .from("user_content_authors")
        .upsert(authorsToInsert, {
          onConflict: "user_id,twitter_user_id",
        })
        .select();

      if (upsertError) {
        console.error("[add-public-list] Failed to upsert authors:", upsertError);
      } else {
        authorsAdded = upserted?.length || 0;
      }
    }

    return NextResponse.json({
      group,
      authorsAdded,
      membersFetched: allMembers.length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    console.error("[add-public-list] Error:", message, error);
    return NextResponse.json(
      { error: `Failed to add public list: ${message}` },
      { status: 500 },
    );
  }
}
