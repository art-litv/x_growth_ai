import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function PUT(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    const { startTime, timeGap } = await request.json();

    const { error } = await supabase
      .from("users")
      .update({
        scheduling_start_time: startTime,
        scheduling_time_gap: timeGap,
      })
      .eq("id", accountUserId);

    if (error) {
      console.error("Failed to update scheduling preferences:", error);
      return NextResponse.json(
        { error: "Failed to update preferences" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating scheduling preferences:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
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
      .from("users")
      .select("scheduling_start_time, scheduling_time_gap")
      .eq("id", accountUserId)
      .single();

    if (error) {
      console.error("Failed to get scheduling preferences:", error);
      return NextResponse.json(
        { error: "Failed to get preferences" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      startTime: data?.scheduling_start_time || "10:00",
      timeGap: data?.scheduling_time_gap || 60,
    });
  } catch (error) {
    console.error("Error getting scheduling preferences:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
