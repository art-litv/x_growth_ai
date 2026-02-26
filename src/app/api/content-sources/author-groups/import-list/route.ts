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
  checkDailyAuthorOps,
  incrementDailyAuthorOps,
  countLimitedAuthors,
  countAuthorGroups,
} from "@/lib/plans/limits";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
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

    if (!userData?.twitter_id) {
      return NextResponse.json(
        { error: "Twitter user ID not found" },
        { status: 400 },
      );
    }

    // Fetch members from the source list via official Twitter API v2 (supports private lists)
    const client = new TwitterApi(accessToken);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allMembers: any[] = [];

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
        allMembers.push({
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

    let currentAuthorCount: number;
    try {
      currentAuthorCount = await countLimitedAuthors(supabase, user.id);
    } catch {
      console.error("[import-list] Failed to check author count");
      return NextResponse.json(
        { error: "Failed to check author limit" },
        { status: 500 },
      );
    }

    const remaining = Math.max(0, limits.maxAuthors - currentAuthorCount);

    if (remaining === 0) {
      return NextResponse.json(
        {
          error: `Author limit reached (${limits.maxAuthors}). Remove some authors to add new ones.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Cap members to remaining slots
    const cappedMembers = allMembers.slice(0, remaining);

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(
      supabase,
      user.id,
      cappedMembers.length,
    );
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    // Create a new private Twitter list as a Commeta clone
    const uniqueName = await getUniqueListName(
      accessToken,
      userData.twitter_id,
      name.trim(),
    );

    const newListId = await createPrivateTwitterList(accessToken, uniqueName);

    // Add capped members to the new private list
    const memberTwitterIds = cappedMembers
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
    if (cappedMembers.length > 0) {
      const authorsToInsert = cappedMembers.map((m) => ({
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
        if (authorsAdded > 0) {
          await incrementDailyAuthorOps(supabase, user.id, authorsAdded);
        }
      }
    }

    const skipped = allMembers.length - cappedMembers.length;

    return NextResponse.json({
      group,
      authorsAdded,
      membersFetched: allMembers.length,
      ...(skipped > 0 && {
        warning: `Only ${cappedMembers.length} of ${allMembers.length} members added — author limit is ${limits.maxAuthors}.`,
      }),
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
