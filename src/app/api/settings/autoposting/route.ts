import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkFeatureAllowed } from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function PATCH(request: Request) {
  try {
    const { enabled } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    // Plan enforcement: autoposting requires Pro+
    if (enabled) {
      const allowed = await checkFeatureAllowed(
        supabase,
        user.id,
        "allowAutoposting",
      );
      if (!allowed) {
        return NextResponse.json(
          {
            error:
              "Autoposting is not available on your current plan. Upgrade to Pro to unlock this feature.",
          },
          { status: 403 },
        );
      }
    }

    const { error } = await supabase
      .from("user_settings")
      .update({
        autoposting_enabled: enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", accountUserId);

    if (error) {
      console.error("Failed to update autoposting setting:", error);
      return NextResponse.json(
        { error: "Failed to update setting" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, enabled });
  } catch (error) {
    console.error("Autoposting setting error:", error);
    return NextResponse.json(
      { error: "Failed to update setting" },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    const { data, error } = await supabase
      .from("user_settings")
      .select("autoposting_enabled")
      .eq("user_id", accountUserId)
      .single();

    if (error) {
      return NextResponse.json({ enabled: false });
    }

    return NextResponse.json({ enabled: data?.autoposting_enabled || false });
  } catch (error) {
    console.error("Autoposting setting error:", error);
    return NextResponse.json({ enabled: false });
  }
}
