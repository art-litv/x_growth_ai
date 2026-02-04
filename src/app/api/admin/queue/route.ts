import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const serviceClient = await createServiceClient();

  const { data, error } = await serviceClient
    .from("post_queue")
    .select("*, users(email)")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    console.error("[Admin Queue] Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Calculate stats
  const stats = (data || []).reduce(
    (acc, item) => {
      const status = item.status as string;
      if (status in acc) {
        acc[status as keyof typeof acc]++;
      }
      return acc;
    },
    { pending: 0, scheduled: 0, completed: 0, failed: 0 },
  );

  return NextResponse.json({ queue: data, stats });
}
