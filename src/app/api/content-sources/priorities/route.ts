import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { getEffectiveLimits, getUserPlan } from "@/lib/plans/limits";

export type ContentSourceType =
  | "communities"
  | "authors"
  | "topics"
  | "keywords";

export interface ContentSourcePriority {
  id: string;
  user_id: string;
  source_type: ContentSourceType;
  priority: number;
  is_enabled: boolean;
  is_boosted: boolean;
  selected_topic_ids: string[] | null;
  selected_author_group_ids: string[] | null;
  selected_community_ids: string[] | null;
  created_at: string | null;
  updated_at: string | null;
}

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const { data: priorities, error } = await supabase
    .from("content_source_priorities")
    .select("*")
    .eq("user_id", accountUserId)
    .order("priority", { ascending: true });

  if (error) {
    console.error("Error fetching priorities:", error);
    return NextResponse.json(
      { error: "Failed to fetch priorities" },
      { status: 500 },
    );
  }

  return NextResponse.json({ priorities: priorities || [] });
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

  const body = await request.json();
  const { source_type, item_id } = body as {
    source_type: ContentSourceType;
    item_id: string;
  };

  if (!source_type || !item_id) {
    return NextResponse.json(
      { error: "source_type and item_id are required" },
      { status: 400 },
    );
  }

  const columnMap: Record<ContentSourceType, string | null> = {
    topics: "selected_topic_ids",
    authors: "selected_author_group_ids",
    communities: "selected_community_ids",
    keywords: null,
  };

  const column = columnMap[source_type];
  if (!column) {
    return NextResponse.json(
      { error: "Cannot auto-include for this source type" },
      { status: 400 },
    );
  }

  // Find existing priority for this source type
  const { data: existing } = await supabase
    .from("content_source_priorities")
    .select(
      "id, selected_topic_ids, selected_author_group_ids, selected_community_ids",
    )
    .eq("user_id", accountUserId)
    .eq("source_type", source_type)
    .single();

  if (!existing) {
    return NextResponse.json({
      updated: false,
      reason: "no_source_configured",
    });
  }

  const currentIds: string[] =
    (column === "selected_topic_ids"
      ? existing.selected_topic_ids
      : column === "selected_author_group_ids"
        ? existing.selected_author_group_ids
        : existing.selected_community_ids) || [];

  if (currentIds.includes(item_id)) {
    return NextResponse.json({ updated: false, reason: "already_included" });
  }

  const { error } = await supabase
    .from("content_source_priorities")
    .update({ [column]: [...currentIds, item_id] })
    .eq("id", existing.id);

  if (error) {
    console.error("Error updating priority:", error);
    return NextResponse.json(
      { error: "Failed to update priority" },
      { status: 500 },
    );
  }

  return NextResponse.json({ updated: true });
}

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const body = await request.json();
  const { priorities } = body as {
    priorities: Array<{
      source_type: ContentSourceType;
      priority: number;
      is_enabled: boolean;
      is_boosted?: boolean;
      selected_topic_ids?: string[] | null;
      selected_author_group_ids?: string[] | null;
      selected_community_ids?: string[] | null;
    }>;
  };

  if (!priorities || !Array.isArray(priorities)) {
    return NextResponse.json(
      { error: "Invalid priorities data" },
      { status: 400 },
    );
  }

  // Validate: max 4 sources, one of each type
  const sourceTypes = priorities.map((p) => p.source_type);
  const uniqueTypes = new Set(sourceTypes);

  if (sourceTypes.length !== uniqueTypes.size) {
    return NextResponse.json(
      { error: "Duplicate source types not allowed" },
      { status: 400 },
    );
  }

  const userPlan = await getUserPlan(supabase, user.id);
  const limits = getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

  if (priorities.length > limits.maxContentSources) {
    return NextResponse.json(
      {
        error: `Maximum ${limits.maxContentSources} content sources allowed`,
      },
      { status: 400 },
    );
  }

  try {
    // Delete existing priorities for this user
    await supabase
      .from("content_source_priorities")
      .delete()
      .eq("user_id", accountUserId);

    // Insert new priorities
    if (priorities.length > 0) {
      const { error: insertError } = await supabase
        .from("content_source_priorities")
        .insert(
          priorities.map((p) => ({
            user_id: accountUserId,
            source_type: p.source_type,
            priority: p.priority,
            is_enabled: p.is_enabled,
            is_boosted: false,
            selected_topic_ids: p.selected_topic_ids || null,
            selected_author_group_ids: p.selected_author_group_ids || null,
            selected_community_ids: p.selected_community_ids || null,
          })),
        );

      if (insertError) {
        console.error("Error inserting priorities:", insertError);
        return NextResponse.json(
          { error: "Failed to save priorities" },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error saving priorities:", error);
    return NextResponse.json(
      { error: "Failed to save priorities" },
      { status: 500 },
    );
  }
}
