import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

    // Fetch user's owned lists from official Twitter API
    const listsUrl = `https://api.twitter.com/2/users/${userData.twitter_id}/owned_lists?list.fields=member_count,description,created_at&expansions=owner_id&user.fields=profile_image_url`;

    const response = await fetch(listsUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error("Twitter API error:", response.status, errorData);
      return NextResponse.json(
        { error: "Failed to fetch lists from Twitter", details: errorData },
        { status: response.status },
      );
    }

    const data = await response.json();

    // Map to simpler format
    const lists = (data.data || []).map(
      (list: {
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
      }),
    );

    return NextResponse.json({ lists });
  } catch (error) {
    console.error("Failed to fetch Twitter lists:", error);
    return NextResponse.json(
      { error: "Failed to fetch Twitter lists" },
      { status: 500 },
    );
  }
}
