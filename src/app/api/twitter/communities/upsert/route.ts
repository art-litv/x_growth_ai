import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { community } = await request.json();

    if (!community?.twitter_community_id || !community?.name) {
      return NextResponse.json(
        { error: "community.twitter_community_id and community.name are required" },
        { status: 400 },
      );
    }

    // Upsert: insert or update the community in twitter_communities
    const { data: upserted, error: upsertError } = await supabase
      .from("twitter_communities")
      .upsert(
        {
          twitter_community_id: community.twitter_community_id,
          name: community.name,
          description: community.description || null,
          member_count: community.member_count || null,
          banner_url: community.banner_url || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "twitter_community_id" },
      )
      .select("id")
      .single();

    if (upsertError) {
      console.error("Community upsert error:", upsertError);
      return NextResponse.json(
        { error: "Failed to upsert community" },
        { status: 500 },
      );
    }

    return NextResponse.json({ id: upserted.id });
  } catch (error) {
    console.error("Community upsert error:", error);
    return NextResponse.json(
      { error: "Failed to upsert community" },
      { status: 500 },
    );
  }
}
