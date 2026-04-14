import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("users")
    .select("advanced_onboarding_state")
    .eq("id", user.id)
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Failed to load onboarding state" },
      { status: 500 },
    );
  }

  return NextResponse.json({ state: data.advanced_onboarding_state });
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
  const { state } = body;

  if (!state || typeof state !== "object") {
    return NextResponse.json({ error: "Invalid state" }, { status: 400 });
  }

  const { error } = await supabase
    .from("users")
    .update({ advanced_onboarding_state: state })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Failed to save onboarding state" },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}
