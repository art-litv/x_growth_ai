import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

function isValidTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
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

    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);
    const body = await request.json();
    const timezone =
      typeof body?.timezone === "string" ? body.timezone.trim() : "";

    if (!timezone || !isValidTimezone(timezone)) {
      return NextResponse.json({ error: "Invalid timezone" }, { status: 400 });
    }

    const { data: existingUser, error: existingUserError } = await supabase
      .from("users")
      .select("timezone")
      .eq("id", accountUserId)
      .single();

    if (existingUserError) {
      console.error("Failed to load current timezone:", existingUserError);
      return NextResponse.json(
        { error: "Failed to load timezone" },
        { status: 500 },
      );
    }

    const currentTimezone = existingUser?.timezone?.trim();
    if (currentTimezone) {
      return NextResponse.json({
        success: true,
        timezone: currentTimezone,
        updated: false,
      });
    }

    let updateQuery = supabase
      .from("users")
      .update({
        timezone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", accountUserId);

    updateQuery =
      existingUser?.timezone === null
        ? updateQuery.is("timezone", null)
        : updateQuery.eq("timezone", "");

    const { error: updateError } = await updateQuery;

    if (updateError) {
      console.error("Failed to autosave timezone:", updateError);
      return NextResponse.json(
        { error: "Failed to save timezone" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      timezone,
      updated: true,
    });
  } catch (error) {
    console.error("Timezone autosave error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
