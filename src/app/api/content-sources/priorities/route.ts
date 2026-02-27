import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserPlan } from "@/lib/plans/limits";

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

  const { data: priorities, error } = await supabase
    .from("content_source_priorities")
    .select("*")
    .eq("user_id", user.id)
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

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { priorities } = body as {
    priorities: Array<{
      source_type: ContentSourceType;
      priority: number;
      is_enabled: boolean;
      is_boosted?: boolean;
      selected_topic_ids?: string[] | null;
      selected_author_group_ids?: string[] | null;
    }>;
  };

  // Server-side plan check: only pro/max/open_beta can use is_boosted
  const { plan } = await getUserPlan(supabase, user.id);
  const canBoost = plan === "pro" || plan === "max" || plan === "open_beta";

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

  if (priorities.length > 4) {
    return NextResponse.json(
      { error: "Maximum 4 content sources allowed" },
      { status: 400 },
    );
  }

  try {
    // Delete existing priorities for this user
    await supabase
      .from("content_source_priorities")
      .delete()
      .eq("user_id", user.id);

    // Insert new priorities
    if (priorities.length > 0) {
      const { error: insertError } = await supabase
        .from("content_source_priorities")
        .insert(
          priorities.map((p) => ({
            user_id: user.id,
            source_type: p.source_type,
            priority: p.priority,
            is_enabled: p.is_enabled,
            is_boosted: canBoost ? (p.is_boosted ?? false) : false,
            selected_topic_ids: p.selected_topic_ids || null,
            selected_author_group_ids: p.selected_author_group_ids || null,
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
