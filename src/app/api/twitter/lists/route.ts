import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  getMockLists,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({ lists: getMockLists(testUserContext) });
    }

    // Get user's Twitter ID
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

    // Get valid access token (refreshes if expired)
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    const listFields =
      "list.fields=member_count,description,created_at&expansions=owner_id&user.fields=profile_image_url";

    // Fetch owned lists and followed lists in parallel
    const [ownedRes, followedRes] = await Promise.all([
      fetch(
        `https://api.twitter.com/2/users/${userData.twitter_id}/owned_lists?${listFields}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      ),
      fetch(
        `https://api.twitter.com/2/users/${userData.twitter_id}/followed_lists?${listFields}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      ),
    ]);

    if (!ownedRes.ok) {
      const errorData = await ownedRes.json().catch(() => ({}));
      console.error("Twitter API error (owned_lists):", ownedRes.status, errorData);
      return NextResponse.json(
        { error: "Failed to fetch lists from Twitter", details: errorData },
        { status: ownedRes.status },
      );
    }

    const ownedData = await ownedRes.json();
    const followedData = followedRes.ok
      ? await followedRes.json()
      : { data: [] };

    // Map to simpler format and deduplicate by ID
    const mapList = (list: {
      id: string;
      name: string;
      description?: string;
      member_count?: number;
      created_at?: string;
    }) => ({
      id: list.id,
      name: list.name,
      description: list.description || null,
      member_count: list.member_count || 0,
      created_at: list.created_at || null,
    });

    const seenIds = new Set<string>();
    const lists: ReturnType<typeof mapList>[] = [];

    for (const list of ownedData.data || []) {
      if (!seenIds.has(list.id)) {
        seenIds.add(list.id);
        lists.push(mapList(list));
      }
    }
    for (const list of followedData.data || []) {
      if (!seenIds.has(list.id)) {
        seenIds.add(list.id);
        lists.push(mapList(list));
      }
    }

    return NextResponse.json({ lists });
  } catch (error) {
    console.error("Failed to fetch Twitter lists:", error);
    return NextResponse.json(
      { error: "Failed to fetch Twitter lists" },
      { status: 500 },
    );
  }
}
