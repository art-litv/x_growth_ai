import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  countAuthorGroups,
  isLimitedFreeTrial,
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
    const { sourceTwitterListId, name, authorCount } = body as {
      sourceTwitterListId: string;
      name: string;
      authorCount: number;
    };

    if (
      !sourceTwitterListId ||
      !name?.trim() ||
      !Number.isInteger(authorCount) ||
      authorCount < 0
    ) {
      return NextResponse.json(
        { error: "sourceTwitterListId, name, and authorCount are required" },
        { status: 400 },
      );
    }

    const userPlan = await getUserPlan(supabase, user.id);
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );
    const limitedFreeTrial = isLimitedFreeTrial(
      userPlan.subscriptionStatus,
      userPlan.planLimitsOverride,
    );

    if (limitedFreeTrial) {
      return NextResponse.json(
        {
          error:
            "During the free trial only one public list can be added. Importing private lists unlocks after the trial ends.",
          code: "TRIAL_RESTRICTED",
        },
        { status: 403 },
      );
    }

    // Enforce author group limit before any paid fetch/create work.
    // Check author group limit
    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to import a new one.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Store only a reference to the existing X list. Do not fetch, copy, or
    // persist list members.
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: sourceTwitterListId,
        twitter_list_is_own: false,
        is_public_reference: false,
      })
      .select()
      .single();

    if (groupError) {
      console.error("[import-list] Failed to create author group:", groupError);
      return NextResponse.json(
        { error: "Failed to create group" },
        { status: 500 },
      );
    }

    return NextResponse.json({ group });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    console.error("[import-list] Error:", message, error);
    return NextResponse.json(
      { error: `Failed to import list: ${message}` },
      { status: 500 },
    );
  }
}
