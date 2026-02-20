import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  createPrivateTwitterList,
  addMembersToTwitterList,
  getUniqueListName,
} from "@/lib/twitter/lists";

const TWITTER_API_BASE = "https://api.twitterapi.io";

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

    // Fetch members from the source list via twitterapi.io
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allMembers: any[] = [];
    let cursor: string | null = null;
    let hasMore = true;

    while (hasMore) {
      const url = new URL(`${TWITTER_API_BASE}/twitter/list/members`);
      url.searchParams.set("list_id", sourceTwitterListId);
      if (cursor) {
        url.searchParams.set("cursor", cursor);
      }

      const response = await fetch(url.toString(), {
        headers: { "X-API-Key": apiKey },
      });

      const data = await response.json();

      if (!response.ok || data.status === "error") {
        console.error(
          "[import-list] twitterapi.io list members error:",
          response.status,
          data.msg,
        );
        break;
      }

      allMembers.push(...(data.members || []));
      cursor = data.next_cursor || null;
      hasMore = !!data.has_next_page && !!cursor;
      if (allMembers.length >= 200) break;
    }

    // Create a new private Twitter list as a Commeta clone
    const uniqueName = await getUniqueListName(
      accessToken,
      userData.twitter_id,
      name.trim(),
    );

    const newListId = await createPrivateTwitterList(accessToken, uniqueName);

    // Add members to the new private list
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
