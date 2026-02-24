import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface CommunityRow {
  id: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  topic_id: string | null;
}

export async function POST(request: Request) {
  try {
    const { query, topic_ids } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Build the query
    let dbQuery = supabase
      .from("twitter_communities")
      .select(
        "id, twitter_community_id, name, description, member_count, banner_url, topic_id",
      )
      .order("member_count", { ascending: false });

    // Filter by topic_ids if provided
    let filterTopicIds: string[] | undefined = topic_ids;

    // If no explicit topic_ids, use the user's selected topics
    if (!filterTopicIds) {
      const { data: userTopics } = await supabase
        .from("user_topics")
        .select("topic_id")
        .eq("user_id", user.id);

      if (userTopics && userTopics.length > 0) {
        filterTopicIds = userTopics.map((t) => t.topic_id);
      }
    }

    if (filterTopicIds && filterTopicIds.length > 0) {
      // Include communities matching the topics OR communities with no topic_id (backward compat)
      dbQuery = dbQuery.or(
        `topic_id.in.(${filterTopicIds.join(",")}),topic_id.is.null`,
      );
    }

    // Text search filter
    if (query && query.trim()) {
      const searchTerm = query.trim().toLowerCase();
      dbQuery = dbQuery.or(
        `name.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`,
      );
    }

    const { data: communities, error } = await dbQuery.limit(100);

    if (error) {
      console.error("[communities/search] DB query error:", error);
      return NextResponse.json(
        { error: "Failed to search communities" },
        { status: 500 },
      );
    }

    const result = (communities || []).map((c: CommunityRow) => ({
      id: c.twitter_community_id,
      name: c.name,
      description: c.description || "",
      member_count: c.member_count || 0,
      banner_url: c.banner_url || "",
    }));

    return NextResponse.json({ communities: result });
  } catch (error) {
    console.error("[communities/search] Error:", error);
    return NextResponse.json(
      { error: "Failed to search communities" },
      { status: 500 },
    );
  }
}
