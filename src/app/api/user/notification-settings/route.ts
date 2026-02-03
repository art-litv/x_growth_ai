import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("users")
    .select("notification_frequency")
    .eq("id", user.id)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    notification_frequency: data?.notification_frequency || "default",
  });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await request.json();
  const { notification_frequency } = body;

  const validFrequencies = [
    "default",
    "occasionally",
    "rare",
    "daily",
    "disabled",
  ];

  if (!validFrequencies.includes(notification_frequency)) {
    return NextResponse.json(
      { error: "Invalid notification frequency" },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("users")
    .update({ notification_frequency })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, notification_frequency });
}
