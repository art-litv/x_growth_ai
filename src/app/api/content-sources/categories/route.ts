import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  try {
    const body = await request.json();
    const { name, description, color, default_tone_of_voice, author_username, keyword_ids } = body;

    if (!name?.trim()) {
      return NextResponse.json(
        { error: "Topic name is required" },
        { status: 400 },
      );
    }

    // Enforce topic limit
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = userPlan.isAdmin
      ? ADMIN_LIMITS
      : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

    const { count, error: countError } = await supabase
      .from("categories")
      .select("id", { count: "exact", head: true })
      .eq("user_id", accountUserId);

    if (countError) {
      console.error("[categories] Count error:", countError);
      return NextResponse.json(
        { error: "Failed to check topic limit" },
        { status: 500 },
      );
    }

    if ((count ?? 0) >= limits.maxTopics) {
      return NextResponse.json(
        {
          error: `Topics limit reached (${limits.maxTopics}). Delete some topics to add new ones.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Create the category
    const { data: newCategory, error: insertError } = await supabase
      .from("categories")
      .insert({
        user_id: accountUserId,
        name: name.trim(),
        description: description?.trim() || null,
        color: color || null,
        default_tone_of_voice: default_tone_of_voice || null,
        author_username: author_username || null,
      })
      .select()
      .single();

    if (insertError) {
      console.error("[categories] Insert error:", insertError);
      return NextResponse.json(
        { error: "Failed to create topic" },
        { status: 500 },
      );
    }

    // Add keyword associations
    if (keyword_ids && keyword_ids.length > 0) {
      const { error: kwError } = await supabase.from("category_keywords").insert(
        keyword_ids.map((keywordId: string) => ({
          category_id: newCategory.id,
          keyword_id: keywordId,
        })),
      );

      if (kwError) {
        console.error("[categories] Keyword insert error:", kwError);
      }
    }

    return NextResponse.json({ category: newCategory });
  } catch (err) {
    console.error("[categories] Error:", err);
    return NextResponse.json(
      { error: "Failed to create topic" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  try {
    const body = await request.json();
    const { category_id, name, description, color, default_tone_of_voice, author_username, keyword_ids } = body;

    if (!category_id) {
      return NextResponse.json(
        { error: "category_id is required" },
        { status: 400 },
      );
    }

    // Verify ownership
    const { data: existing, error: fetchError } = await supabase
      .from("categories")
      .select("id")
      .eq("id", category_id)
      .eq("user_id", accountUserId)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: "Topic not found" },
        { status: 404 },
      );
    }

    // Update the category
    const { error: updateError } = await supabase
      .from("categories")
      .update({
        name: name?.trim(),
        description: description?.trim() || null,
        color: color || null,
        default_tone_of_voice: default_tone_of_voice || null,
        author_username: author_username || null,
      })
      .eq("id", category_id);

    if (updateError) {
      console.error("[categories] Update error:", updateError);
      return NextResponse.json(
        { error: "Failed to update topic" },
        { status: 500 },
      );
    }

    // Update keyword associations
    if (keyword_ids !== undefined) {
      await supabase
        .from("category_keywords")
        .delete()
        .eq("category_id", category_id);

      if (keyword_ids.length > 0) {
        await supabase.from("category_keywords").insert(
          keyword_ids.map((keywordId: string) => ({
            category_id,
            keyword_id: keywordId,
          })),
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[categories] Error:", err);
    return NextResponse.json(
      { error: "Failed to update topic" },
      { status: 500 },
    );
  }
}
