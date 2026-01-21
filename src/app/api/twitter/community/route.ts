import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const communityId = searchParams.get("id");

    if (!communityId) {
      return NextResponse.json(
        { error: "Community ID required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    // Check if exists in DB
    const { data: existing } = await supabase
      .from("twitter_communities")
      .select("*")
      .eq("twitter_community_id", communityId)
      .single();

    if (existing) {
      return NextResponse.json({ community: existing });
    }

    // Fetch from twitterapi.io
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "API key not configured" },
        { status: 500 },
      );
    }

    const response = await fetch(
      `${TWITTER_API_BASE}/twitter/community/info?community_id=${communityId}`,
      {
        headers: { "X-API-Key": apiKey },
      },
    );

    const data = await response.json();

    if (!response.ok || data.status === "error" || !data.community_info) {
      return NextResponse.json(
        { error: data.detail || data.msg || "Failed to fetch community" },
        { status: 404 },
      );
    }

    const c = data.community_info;
    const communityData = {
      twitter_community_id: c.id || communityId,
      name: c.name || "",
      description: c.description || "",
      member_count: c.member_count || 0,
      banner_url: c.banner_url || "",
      primary_topic: c.primary_topic?.name || "",
    };

    // Insert into DB (ignore primary_topic for now if column doesn't exist)
    const { data: inserted, error } = await supabase
      .from("twitter_communities")
      .insert({
        twitter_community_id: communityData.twitter_community_id,
        name: communityData.name,
        description: communityData.description,
        member_count: communityData.member_count,
        banner_url: communityData.banner_url,
      })
      .select()
      .single();

    if (error) {
      console.error("Insert error:", error);
      // Return data even if insert fails
      return NextResponse.json({ community: communityData });
    }

    // Add primary_topic to response
    return NextResponse.json({
      community: { ...inserted, primary_topic: communityData.primary_topic },
    });
  } catch (error) {
    console.error("Community fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch community" },
      { status: 500 },
    );
  }
}
