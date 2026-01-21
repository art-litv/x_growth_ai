import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface TwitterCommunity {
  id: string;
  name: string;
  description: string;
  member_count: number;
  banner_url: string;
}

export async function POST(request: Request) {
  try {
    const { query, queries } = await request.json();

    // Support single query or multiple queries
    const searchQueries: string[] = queries || (query ? [query] : []);

    if (searchQueries.length === 0) {
      return NextResponse.json(
        { error: "Search query is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's Twitter access token
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_access_token")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_access_token) {
      return NextResponse.json(
        { error: "Twitter not connected" },
        { status: 400 },
      );
    }

    // Combine all queries into single OR query for efficiency
    const combinedQuery = searchQueries.join(" OR ");

    // Twitter API v2 Communities search
    const searchUrl = new URL("https://api.twitter.com/2/communities/search");
    searchUrl.searchParams.set("query", combinedQuery);
    searchUrl.searchParams.set(
      "community.fields",
      "id,name,description,member_count,created_at",
    );
    searchUrl.searchParams.set("max_results", "20");

    const response = await fetch(searchUrl.toString(), {
      headers: {
        Authorization: `Bearer ${userData.twitter_access_token}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        "Twitter communities search failed:",
        response.status,
        errorText,
      );
      return NextResponse.json(
        { error: "Failed to search communities", communities: [] },
        { status: response.status },
      );
    }

    const data = await response.json();
    const communities: TwitterCommunity[] = (data.data || []).map(
      (c: {
        id: string;
        name: string;
        description?: string;
        member_count?: number;
      }) => ({
        id: c.id,
        name: c.name,
        description: c.description || "",
        member_count: c.member_count || 0,
        banner_url: "",
      }),
    );

    return NextResponse.json({ communities });
  } catch (error) {
    console.error("Community search error:", error);
    return NextResponse.json(
      { error: "Failed to search communities" },
      { status: 500 },
    );
  }
}
