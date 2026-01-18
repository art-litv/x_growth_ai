import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    let query = supabase
      .from("schedule_runs")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (startDate) {
      query = query.gte("created_at", `${startDate}T00:00:00`);
    }
    if (endDate) {
      query = query.lte("created_at", `${endDate}T23:59:59`);
    }

    const { data: runs, error } = await query;

    if (error) {
      console.error("Failed to fetch schedule runs:", error);
      return NextResponse.json(
        { error: "Failed to fetch schedule runs" },
        { status: 500 },
      );
    }

    return NextResponse.json({ runs });
  } catch (error) {
    console.error("Failed to fetch schedule runs:", error);
    return NextResponse.json(
      { error: "Failed to fetch schedule runs" },
      { status: 500 },
    );
  }
}
