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

    const { data: lists, error } = await supabase
      .from("recommended_twitter_lists")
      .select("*")
      .order("display_order", { ascending: true });

    if (error) {
      console.error("Error fetching all recommended lists:", error);
      return NextResponse.json(
        { error: "Failed to fetch recommended lists" },
        { status: 500 },
      );
    }

    return NextResponse.json({ lists: lists || [] });
  } catch (error) {
    console.error("Failed to fetch all recommended lists:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommended lists" },
      { status: 500 },
    );
  }
}
