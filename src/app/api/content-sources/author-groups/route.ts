import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  createPrivateTwitterList,
  addMembersToTwitterList,
  deleteTwitterList,
  getUniqueListName,
} from "@/lib/twitter/lists";
import {
  checkDailyAuthorOps,
  incrementDailyAuthorOps,
  getUserPlan,
  getEffectiveLimits,
  countAuthorGroups,
  isLimitedFreeTrial,
} from "@/lib/plans/limits";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: groups, error } = await supabase
    .from("author_groups")
    .select(
      "id, name, twitter_list_id, twitter_list_is_own, is_public_reference, created_at",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error fetching author groups:", error);
    return NextResponse.json(
      { error: "Failed to fetch author groups" },
      { status: 500 },
    );
  }

  return NextResponse.json({ groups: groups || [] });
}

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
    const { name, authorTwitterUserIds, twitterListId } = body as {
      name: string;
      authorTwitterUserIds?: string[];
      twitterListId?: string;
    };

    if (!name?.trim()) {
      return NextResponse.json(
        { error: "Group name is required" },
        { status: 400 },
      );
    }

    // Check author group limit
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
            "During the free trial only one public list can be added. Private lists and manual list groups unlock after the trial ends.",
          code: "TRIAL_RESTRICTED",
        },
        { status: 403 },
      );
    }

    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to create a new one.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(supabase, user.id, 1);
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    // Create the group in DB
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: twitterListId || null,
      })
      .select()
      .single();

    if (groupError) {
      console.error("Failed to create author group:", groupError);
      return NextResponse.json(
        { error: "Failed to create group" },
        { status: 500 },
      );
    }

    // Increment daily ops after successful group creation
    await incrementDailyAuthorOps(supabase, user.id, 1);

    // If a twitter_list_id was provided (e.g. importing existing list), we're done
    if (twitterListId) {
      return NextResponse.json({ group });
    }

    // Otherwise, create a private Twitter list for this group
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      console.warn(
        "[author-groups] No valid Twitter token — group created without list",
      );
      return NextResponse.json({ group });
    }

    const { data: userData } = await supabase
      .from("users")
      .select("twitter_id")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_id) {
      console.warn(
        "[author-groups] No twitter_id — group created without list",
      );
      return NextResponse.json({ group });
    }

    try {
      const uniqueName = await getUniqueListName(
        accessToken,
        userData.twitter_id,
        name.trim(),
      );

      const listId = await createPrivateTwitterList(accessToken, uniqueName);

      // Update the group with the twitter list ID — mark as our own list
      await supabase
        .from("author_groups")
        .update({ twitter_list_id: listId, twitter_list_is_own: true })
        .eq("id", group.id);

      group.twitter_list_id = listId;
      group.twitter_list_is_own = true;

      // Add members if provided
      if (authorTwitterUserIds && authorTwitterUserIds.length > 0) {
        await addMembersToTwitterList(
          accessToken,
          listId,
          authorTwitterUserIds,
        );
      }
    } catch (listError) {
      console.error(
        "[author-groups] Failed to create Twitter list:",
        listError,
      );
      // Group is still created in DB, just without a list
    }

    return NextResponse.json({ group });
  } catch (error) {
    console.error("Error in POST /author-groups:", error);
    return NextResponse.json(
      { error: "Failed to create group" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const groupId = searchParams.get("groupId");

    if (!groupId) {
      return NextResponse.json(
        { error: "groupId is required" },
        { status: 400 },
      );
    }

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(supabase, user.id, 1);
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    // Get group to find twitter_list_id and ownership
    const { data: group } = await supabase
      .from("author_groups")
      .select("id, twitter_list_id, twitter_list_is_own")
      .eq("id", groupId)
      .eq("user_id", user.id)
      .single();

    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    // Only delete the Twitter list if we created it (not imported from user's account)
    if (group.twitter_list_id && group.twitter_list_is_own) {
      const accessToken = await getValidTwitterToken(user.id);
      if (accessToken) {
        try {
          await deleteTwitterList(accessToken, group.twitter_list_id);
        } catch (listError) {
          console.error(
            "[author-groups] Failed to delete Twitter list:",
            listError,
          );
          // Continue with DB deletion even if list deletion fails
        }
      }
    }

    // Delete all authors in this group
    await supabase
      .from("user_content_authors")
      .delete()
      .eq("group_id", groupId)
      .eq("user_id", user.id);

    // Delete the group from DB
    const { error } = await supabase
      .from("author_groups")
      .delete()
      .eq("id", groupId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to delete author group:", error);
      return NextResponse.json(
        { error: "Failed to delete group" },
        { status: 500 },
      );
    }

    // Increment daily ops after successful deletion
    await incrementDailyAuthorOps(supabase, user.id, 1);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error in DELETE /author-groups:", error);
    return NextResponse.json(
      { error: "Failed to delete group" },
      { status: 500 },
    );
  }
}
