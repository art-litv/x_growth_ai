import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  countAuthorGroups,
} from "@/lib/plans/limits";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { twitterListId, name, authorCount } = body as {
      twitterListId: string;
      name: string;
      authorCount: number;
    };

    if (
      !twitterListId ||
      !name?.trim() ||
      !Number.isInteger(authorCount) ||
      authorCount < 0
    ) {
      return NextResponse.json(
        { error: "twitterListId, name, and authorCount are required" },
        { status: 400 },
      );
    }

    // Check if this public list is already added
    const { data: existing } = await supabase
      .from("author_groups")
      .select("id")
      .eq("user_id", user.id)
      .eq("twitter_list_id", twitterListId)
      .eq("is_public_reference", true)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "This public list is already added" },
        { status: 409 },
      );
    }

    // Enforce author group limit (counts all group types)
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );

    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to add another.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Insert author_groups row as a public list reference only. Do not fetch
    // or persist list members.
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: twitterListId,
        is_public_reference: true,
        twitter_list_is_own: false,
      })
      .select()
      .single();

    if (groupError) {
      console.error("[add-public-list] Failed to create group:", groupError);
      return NextResponse.json(
        { error: "Failed to add public list" },
        { status: 500 },
      );
    }

    return NextResponse.json({ group });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    console.error("[add-public-list] Error:", message, error);
    return NextResponse.json(
      { error: `Failed to add public list: ${message}` },
      { status: 500 },
    );
  }
}
