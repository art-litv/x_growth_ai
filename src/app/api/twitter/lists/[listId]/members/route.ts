import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getMockListMembers,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ listId: string }> },
) {
  try {
    const { listId } = await params;

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({ members: getMockListMembers(listId) });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    const allMembers: {
      id: string;
      twitter_user_id: string;
      username: string;
      name: string;
      avatar_url: string | null;
      description: string | null;
      followers_count: number;
      profile_url: string;
    }[] = [];

    let cursor: string | null = null;
    let hasMore = true;

    while (hasMore) {
      const url = new URL(`${TWITTER_API_BASE}/twitter/list/members`);
      url.searchParams.set("list_id", listId);
      if (cursor) {
        url.searchParams.set("cursor", cursor);
      }

      const response = await fetch(url.toString(), {
        headers: { "X-API-Key": apiKey },
      });

      const data = await response.json();

      if (!response.ok || data.status === "error") {
        console.error("twitterapi.io list members error:", response.status, data.msg);
        break;
      }

      const members = data.members || [];

      for (const m of members) {
        allMembers.push({
          id: m.id || "",
          twitter_user_id: m.id || "",
          username: m.userName || "",
          name: m.name || "",
          avatar_url: m.profilePicture || null,
          description: m.description || null,
          followers_count: m.followers || 0,
          profile_url: `https://twitter.com/${m.userName}`,
        });
      }

      cursor = data.next_cursor || null;
      hasMore = !!data.has_next_page && !!cursor;

      if (allMembers.length >= 200) break;
    }

    return NextResponse.json({ members: allMembers });
  } catch (error) {
    console.error("Failed to fetch list members:", error);
    return NextResponse.json(
      { error: "Failed to fetch list members" },
      { status: 500 },
    );
  }
}
