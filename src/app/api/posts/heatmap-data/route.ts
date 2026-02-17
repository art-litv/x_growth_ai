import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkFeatureAllowed } from "@/lib/plans/limits";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allowed = await checkFeatureAllowed(supabase, user.id, "allowHeatmap");
    if (!allowed) {
      return NextResponse.json(
        { error: "Heat map requires a Pro plan or higher" },
        { status: 403 },
      );
    }

    const { data: posts, error } = await supabase
      .from("generated_posts")
      .select("published_at, views_count")
      .eq("user_id", user.id)
      .eq("status", "published")
      .not("published_at", "is", null)
      .not("views_count", "is", null);

    if (error) {
      console.error("Error fetching heatmap data:", error);
      return NextResponse.json(
        { error: "Failed to fetch heatmap data" },
        { status: 500 },
      );
    }

    // Aggregate by day-of-week (0=Sun..6=Sat) and hour (0-23)
    const buckets: Record<string, { total: number; count: number }> = {};

    for (const post of posts || []) {
      const date = new Date(post.published_at);
      const day = date.getDay();
      const hour = date.getHours();
      const key = `${day}-${hour}`;

      if (!buckets[key]) {
        buckets[key] = { total: 0, count: 0 };
      }
      buckets[key].total += post.views_count || 0;
      buckets[key].count += 1;
    }

    const cells = Object.entries(buckets).map(([key, { total, count }]) => {
      const [day, hour] = key.split("-").map(Number);
      return {
        day,
        hour,
        avgImpressions: Math.round(total / count),
        postCount: count,
      };
    });

    return NextResponse.json({ cells });
  } catch (error) {
    console.error("Failed to fetch heatmap data:", error);
    return NextResponse.json(
      { error: "Failed to fetch heatmap data" },
      { status: 500 },
    );
  }
}
