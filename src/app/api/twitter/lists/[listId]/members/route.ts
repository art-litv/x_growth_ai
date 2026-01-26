import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";

const TWITTER_API_BASE = "https://api.twitter.com";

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

    // Get valid access token (refreshes if expired)
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected" },
        { status: 400 },
      );
    }

    // Fetch list members from official Twitter API (supports private lists)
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

    let paginationToken: string | null = null;
    let hasMore = true;

    while (hasMore) {
      let membersUrl = `${TWITTER_API_BASE}/2/lists/${listId}/members?user.fields=description,profile_image_url,public_metrics&max_results=100`;
      if (paginationToken) {
        membersUrl += `&pagination_token=${paginationToken}`;
      }

      console.log("Fetching list members from official API:", membersUrl);

      const response = await fetch(membersUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const data = await response.json();
      console.log(
        "Official Twitter API response:",
        response.status,
        JSON.stringify(data).substring(0, 500),
      );

      if (!response.ok) {
        console.error("Twitter API error:", response.status, data);
        break;
      }

      const members = data.data || [];

      for (const m of members) {
        const avatarUrl =
          m.profile_image_url?.replace("_normal", "_200x200") || null;

        allMembers.push({
          id: m.id,
          twitter_user_id: m.id,
          username: m.username || "",
          name: m.name || "",
          avatar_url: avatarUrl,
          description: m.description || null,
          followers_count: m.public_metrics?.followers_count || 0,
          profile_url: `https://twitter.com/${m.username}`,
        });
      }

      paginationToken = data.meta?.next_token || null;
      hasMore = !!paginationToken;

      // Safety limit
      if (allMembers.length >= 200) break;

      // Rate limit delay
      if (hasMore) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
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
