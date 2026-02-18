import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  addMembersToTwitterList,
  removeMemberFromTwitterList,
} from "@/lib/twitter/lists";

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
    const { groupId, authorTwitterUserId, action } = body as {
      groupId: string;
      authorTwitterUserId: string;
      action: "add" | "remove";
    };

    if (!groupId || !authorTwitterUserId || !action) {
      return NextResponse.json(
        { error: "groupId, authorTwitterUserId, and action are required" },
        { status: 400 },
      );
    }

    // Get the group's twitter_list_id
    const { data: group } = await supabase
      .from("author_groups")
      .select("id, twitter_list_id")
      .eq("id", groupId)
      .eq("user_id", user.id)
      .single();

    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    if (!group.twitter_list_id) {
      // No Twitter list associated — nothing to sync
      return NextResponse.json({ success: true, synced: false });
    }

    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json({ success: true, synced: false });
    }

    if (action === "add") {
      await addMembersToTwitterList(accessToken, group.twitter_list_id, [
        authorTwitterUserId,
      ]);
    } else {
      await removeMemberFromTwitterList(
        accessToken,
        group.twitter_list_id,
        authorTwitterUserId,
      );
    }

    return NextResponse.json({ success: true, synced: true });
  } catch (error) {
    console.error("Error in POST /sync-members:", error);
    return NextResponse.json(
      { error: "Failed to sync members" },
      { status: 500 },
    );
  }
}
