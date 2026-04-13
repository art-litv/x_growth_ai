import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  createPrivateTwitterList,
  addMembersToTwitterList,
  fetchPrivateListMembers,
  getUniqueListName,
} from "@/lib/twitter/lists";
import {
  getUserPlan,
  getEffectiveLimits,
  countAuthorGroups,
  isLimitedFreeTrial,
} from "@/lib/plans/limits";
import {
  getMockListMembers,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";
import {
  checkImportAllowed,
  formatImportQuotaResetDate,
  incrementImportQuota,
} from "@/lib/authors/import-quota";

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
    const { sourceTwitterListId, name, authorCount } = body as {
      sourceTwitterListId: string;
      name: string;
      authorCount: number;
    };

    if (
      !sourceTwitterListId ||
      !name?.trim() ||
      !Number.isInteger(authorCount) ||
      authorCount < 0
    ) {
      return NextResponse.json(
        { error: "sourceTwitterListId, name, and authorCount are required" },
        { status: 400 },
      );
    }

    const userPlan = await getUserPlan(supabase, user.id);
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );
    const limitedFreeTrial = isLimitedFreeTrial(
      userPlan.subscriptionStatus,
      userPlan.planLimitsOverride,
    );

    if (limitedFreeTrial) {
      return NextResponse.json(
        {
          error:
            "During the free trial only one public list can be added. Importing private lists unlocks after the trial ends.",
          code: "TRIAL_RESTRICTED",
        },
        { status: 403 },
      );
    }

    const importCheck = await checkImportAllowed(supabase, user.id, {
      authorCount,
      isPrivate: true,
    });

    if (!importCheck.allowed) {
      if (importCheck.reason === "monthly_quota_exceeded") {
        return NextResponse.json(
          {
            error: `You've reached your monthly private author import limit (${importCheck.privateMonthlyLimit ?? authorCount}). Resets on ${formatImportQuotaResetDate(importCheck.resetDate ?? new Date())}.`,
            code: "LIMIT_REACHED",
          },
          { status: 403 },
        );
      }

      if (importCheck.reason === "plan_cap_exceeded") {
        return NextResponse.json(
          {
            error: `This list has ${authorCount} authors but you only have ${importCheck.slotsAvailable ?? 0} slots available on your plan.`,
            code: "LIMIT_REACHED",
          },
          { status: 403 },
        );
      }

      return NextResponse.json(
        {
          error: "Unable to import this list right now.",
          code: "LIMIT_REACHED",
        },
        { status: 429 },
      );
    }

    // Enforce author group limit before any paid fetch/create work.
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

    // Get user's Twitter token and twitter_id only after all guards pass.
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

    const allMembers = testUserContext
      ? getMockListMembers(sourceTwitterListId).map((member) => ({
          id: member.twitter_user_id,
          username: member.username,
          name: member.name,
          avatar_url: member.avatar_url,
          description: member.description,
          followers_count: member.followers_count,
        }))
      : await fetchPrivateListMembers(accessToken, sourceTwitterListId);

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
        console.error("[import-list] Failed to upsert authors:", upsertError);
      } else {
        authorsAdded = upserted?.length || 0;
      }
    }

    await incrementImportQuota(supabase, user.id, {
      type: "private",
      count: authorCount,
    });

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
