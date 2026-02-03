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

  const { data: groups, error } = await supabase
    .from("author_groups")
    .select("id, name")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error fetching author groups:", error);
    return NextResponse.json(
      { error: "Failed to fetch author groups" },
      { status: 500 }
    );
  }

  return NextResponse.json({ groups: groups || [] });
}
