import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchListMembersUnofficial } from "@/lib/twitter/lists";
import {
  getMockListMembers,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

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

    const allMembers = await fetchListMembersUnofficial(apiKey, listId);

    return NextResponse.json({
      members: allMembers.map((member) => ({
        id: member.id,
        twitter_user_id: member.id,
        username: member.username,
        name: member.name,
        avatar_url: member.avatar_url,
        description: member.description,
        followers_count: member.followers_count,
        profile_url: `https://twitter.com/${member.username}`,
      })),
    });
  } catch (error) {
    console.error("Failed to fetch list members:", error);
    return NextResponse.json(
      { error: "Failed to fetch list members" },
      { status: 500 },
    );
  }
}
