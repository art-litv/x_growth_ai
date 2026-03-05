import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Upsert default settings if not exists
    const { data: settings, error } = await supabase
      .from("agent_settings")
      .upsert(
        {
          user_id: user.id,
          auto_add_to_content_machine: false,
        },
        { onConflict: "user_id", ignoreDuplicates: true },
      )
      .select()
      .single();

    if (error) {
      // If upsert had conflict with ignoreDuplicates, just fetch
      const { data: existing } = await supabase
        .from("agent_settings")
        .select("*")
        .eq("user_id", user.id)
        .single();

      return NextResponse.json({ settings: existing });
    }

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Agent settings GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if ("auto_add_to_content_machine" in body) {
      updates.auto_add_to_content_machine = body.auto_add_to_content_machine;
    }
    if ("voice_style_id" in body) {
      updates.voice_style_id = body.voice_style_id;
    }
    if ("general_prompt" in body) {
      updates.general_prompt = body.general_prompt;
    }

    const { data: settings, error } = await supabase
      .from("agent_settings")
      .update(updates)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) {
      console.error("Error updating agent settings:", error);
      return NextResponse.json(
        { error: "Failed to update settings" },
        { status: 500 },
      );
    }

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Agent settings PATCH error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
