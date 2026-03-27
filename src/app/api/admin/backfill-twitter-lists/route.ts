import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  createPrivateTwitterList,
  addMembersToTwitterList,
  getUniqueListName,
} from "@/lib/twitter/lists";

export async function POST() {
  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await authClient
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createServiceClient();

  // Get all groups without a twitter_list_id
  const { data: groups, error: groupsError } = await supabase
    .from("author_groups")
    .select("id, user_id, name")
    .is("twitter_list_id", null);

  if (groupsError) {
    return NextResponse.json({ error: groupsError.message }, { status: 500 });
  }

  if (!groups || groups.length === 0) {
    return NextResponse.json({
      message: "No groups to backfill",
      processed: 0,
    });
  }

  const results: Array<{
    groupId: string;
    groupName: string;
    status: string;
    listId?: string;
  }> = [];

  // Group by user_id to batch process per user
  const groupsByUser: Record<
    string,
    Array<{ id: string; user_id: string; name: string }>
  > = {};
  for (const group of groups) {
    if (!groupsByUser[group.user_id]) {
      groupsByUser[group.user_id] = [];
    }
    groupsByUser[group.user_id].push(group);
  }

  for (const [userId, userGroups] of Object.entries(groupsByUser)) {
    const accessToken = await getValidTwitterToken(userId);
    if (!accessToken) {
      for (const group of userGroups) {
        results.push({
          groupId: group.id,
          groupName: group.name,
          status: "skipped_no_token",
        });
      }
      continue;
    }

    // Get user's twitter_id
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_id")
      .eq("id", userId)
      .single();

    if (!userData?.twitter_id) {
      for (const group of userGroups) {
        results.push({
          groupId: group.id,
          groupName: group.name,
          status: "skipped_no_twitter_id",
        });
      }
      continue;
    }

    for (const group of userGroups) {
      try {
        const uniqueName = await getUniqueListName(
          accessToken,
          userData.twitter_id,
          group.name,
        );

        const listId = await createPrivateTwitterList(accessToken, uniqueName);

        // Get authors in this group
        const { data: authors } = await supabase
          .from("user_content_authors")
          .select("twitter_user_id")
          .eq("group_id", group.id)
          .not("twitter_user_id", "is", null);

        const authorIds = (authors || [])
          .map((a) => a.twitter_user_id)
          .filter(Boolean);

        if (authorIds.length > 0) {
          await addMembersToTwitterList(accessToken, listId, authorIds);
        }

        // Update the group — mark as our own list
        await supabase
          .from("author_groups")
          .update({ twitter_list_id: listId, twitter_list_is_own: true })
          .eq("id", group.id);

        results.push({
          groupId: group.id,
          groupName: group.name,
          status: "success",
          listId,
        });
      } catch (error) {
        console.error(
          `[backfill] Failed for group ${group.id} (${group.name}):`,
          error,
        );
        results.push({
          groupId: group.id,
          groupName: group.name,
          status: `error: ${error instanceof Error ? error.message : "unknown"}`,
        });
      }
    }
  }

  return NextResponse.json({
    message: `Processed ${results.length} groups`,
    processed: results.length,
    results,
  });
}
