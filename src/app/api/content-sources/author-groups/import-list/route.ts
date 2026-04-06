import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  createPrivateTwitterList,
  addMembersToTwitterList,
  getUniqueListName,
} from "@/lib/twitter/lists";
import { TwitterApi } from "twitter-api-v2";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
  countAuthorGroups,
  countLimitedAuthors,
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
    const { sourceTwitterListId, name } = body as {
      sourceTwitterListId: string;
      name: string;
    };

    if (!sourceTwitterListId || !name?.trim()) {
      return NextResponse.json(
        { error: "sourceTwitterListId and name are required" },
        { status: 400 },
      );
    }

    // Get user's Twitter token and twitter_id
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    const { data: userData } = await supabase
      .from("users")
      .select("twitter_id")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_id && !testUserContext) {
      return NextResponse.json(
        { error: "Twitter user ID not found" },
        { status: 400 },
      );
    }

    // Fetch members from the source list via official Twitter API v2 (supports private lists)
    const allMembers = testUserContext
      ? getMockListMembers(sourceTwitterListId).map((member) => ({
          id: member.twitter_user_id,
          userName: member.username,
          name: member.name,
          profilePicture: member.avatar_url,
          description: member.description,
          followers: member.followers_count,
        }))
      : await (async () => {
          const client = new TwitterApi(accessToken);
          const membersToReturn: Array<{
            id: string;
            userName: string;
            name: string;
            profilePicture: string | null;
            description: string | null;
            followers: number;
          }> = [];

          try {
            const members = await client.v2.listMembers(sourceTwitterListId, {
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
                userName: member.username,
                name: member.name,
                profilePicture: member.profile_image_url || null,
                description: member.description || null,
                followers: member.public_metrics?.followers_count || 0,
              });
            }
          } catch (e) {
            console.error("[import-list] Failed to fetch list members via v2:", e);
          }

          return membersToReturn;
        })();

    // Enforce plan limits
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = userPlan.isAdmin
      ? ADMIN_LIMITS
      : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

    // Check author group limit
    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to import a new one.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Check author limit (all-or-nothing — don't cap, reject if it would exceed)
    const currentAuthorCount = await countLimitedAuthors(supabase, user.id);
    if (currentAuthorCount + allMembers.length > limits.maxAuthors) {
      return NextResponse.json(
        {
          error: `Importing this list (${allMembers.length} members) would exceed your author limit (${limits.maxAuthors}). You currently have ${currentAuthorCount} authors. Remove some authors to make room.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Create a new private Twitter list as a Commeta clone
    const uniqueName = await getUniqueListName(
      accessToken,
      userData?.twitter_id || `mock-${user.id}`,
      name.trim(),
    );

    const newListId = await createPrivateTwitterList(accessToken, uniqueName);

    // Add all members to the new private list
    const memberTwitterIds = allMembers
      .map((m) => m.id)
      .filter(Boolean) as string[];

    if (memberTwitterIds.length > 0) {
      await addMembersToTwitterList(accessToken, newListId, memberTwitterIds);
    }

    // Create author_groups row with the new list ID
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: newListId,
        twitter_list_is_own: true,
      })
      .select()
      .single();

    if (groupError) {
      console.error("[import-list] Failed to create author group:", groupError);
      return NextResponse.json(
        { error: "Failed to create group" },
        { status: 500 },
      );
    }

    // Insert authors into user_content_authors
    let authorsAdded = 0;
    if (allMembers.length > 0) {
      const authorsToInsert = allMembers.map((m) => ({
        user_id: user.id,
        twitter_user_id: m.id || "",
        username: m.userName || "",
        name: m.name || "",
        avatar_url: m.profilePicture || null,
        description: m.description || null,
        followers_count: m.followers || 0,
        profile_url: `https://twitter.com/${m.userName}`,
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
        console.error("[import-list] Failed to upsert authors:", upsertError);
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
    console.error("[import-list] Error:", message, error);
    return NextResponse.json(
      { error: `Failed to import list: ${message}` },
      { status: 500 },
    );
  }
}
