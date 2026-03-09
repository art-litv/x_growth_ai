import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("user_communities")
    .select("community_id, twitter_communities!inner(name)")
    .eq("user_id", user.id)
    .order("community_id", { ascending: true });

  if (error) {
    console.error("Error fetching user communities:", error);
    return NextResponse.json(
      { error: "Failed to fetch communities" },
      { status: 500 },
    );
  }

  const communities = (
    (data || []) as Array<{
      community_id: string;
      twitter_communities:
        | {
            name: string;
          }
        | Array<{
            name: string;
          }>;
    }>
  ).map((community) => {
    const joinedCommunity = Array.isArray(community.twitter_communities)
      ? community.twitter_communities[0]
      : community.twitter_communities;

    return {
      id: community.community_id,
      name: joinedCommunity?.name || "Unknown community",
    };
  });

  return NextResponse.json({ communities });
}
