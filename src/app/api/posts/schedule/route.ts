import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface ScheduledPostRequest {
  categoryId: string;
  categoryName: string;
  scheduledDate: string;
}

export async function POST(request: Request) {
  try {
    const { posts } = (await request.json()) as {
      posts: ScheduledPostRequest[];
    };

    if (!posts || posts.length === 0) {
      return NextResponse.json(
        { error: "Posts array is required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Insert scheduled posts immediately with draft status
    const postsToInsert = posts.map((p) => ({
      user_id: user.id,
      category_id: p.categoryId,
      title: "",
      content: "",
      status: "draft",
      scheduled_date: p.scheduledDate,
      tags: [],
    }));

    // Use type assertion for new columns
    const { data: insertedPosts, error } = await (
      supabase as unknown as {
        from: (table: string) => {
          insert: (data: unknown[]) => {
            select: () => Promise<{
              data:
                | { id: string; scheduled_date: string; category_id: string }[]
                | null;
              error: Error | null;
            }>;
          };
        };
      }
    )
      .from("generated_posts")
      .insert(postsToInsert)
      .select();

    if (error) {
      console.error("Failed to insert posts:", error);
      return NextResponse.json(
        { error: "Failed to create posts", details: error.message },
        { status: 500 }
      );
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
      "http://localhost:3000";

    const postIds = insertedPosts?.map((p) => p.id) || [];
    fetch(`${baseUrl}/api/cron/generate-posts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postIds }),
    }).catch((e) =>
      console.error("[schedule] Failed to trigger generation:", e)
    );

    return NextResponse.json({ posts: insertedPosts });
  } catch (error) {
    console.error("Failed to schedule posts:", error);
    return NextResponse.json(
      { error: "Failed to schedule posts" },
      { status: 500 }
    );
  }
}
