import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
  checkDailyAuthorOps,
  incrementDailyAuthorOps,
} from "@/lib/plans/limits";

interface AuthorInput {
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
  source: string;
  group_id: string | null;
  list_name?: string | null;
}

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { authors } = body as { authors: AuthorInput[] };

    if (!authors || authors.length === 0) {
      return NextResponse.json(
        { error: "Authors array is required" },
        { status: 400 },
      );
    }

    // Enforce author limit
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = userPlan.isAdmin
      ? ADMIN_LIMITS
      : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

    const { count, error: countError } = await supabase
      .from("user_content_authors")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (countError) {
      return NextResponse.json(
        { error: "Failed to check author limit" },
        { status: 500 },
      );
    }

    const currentCount = count ?? 0;
    const remaining = Math.max(0, limits.maxAuthors - currentCount);

    if (remaining === 0) {
      return NextResponse.json(
        {
          error: `Authors limit reached (${limits.maxAuthors}). Remove some authors to add new ones.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Trim to what's allowed by total cap
    const authorsToInsert = authors.slice(0, remaining).map((a) => ({
      user_id: user.id,
      twitter_user_id: a.twitter_user_id,
      username: a.username,
      name: a.name,
      avatar_url: a.avatar_url,
      description: a.description,
      followers_count: a.followers_count,
      profile_url: a.profile_url,
      source: a.source,
      group_id: a.group_id,
      list_name: a.list_name || null,
    }));

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(
      supabase,
      user.id,
      authorsToInsert.length,
    );
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    const { data, error: insertError } = await supabase
      .from("user_content_authors")
      .insert(authorsToInsert)
      .select();

    if (insertError) {
      return NextResponse.json(
        { error: "Failed to add authors" },
        { status: 500 },
      );
    }

    // Increment daily ops after successful insert
    await incrementDailyAuthorOps(supabase, user.id, authorsToInsert.length);

    const skipped = authors.length - authorsToInsert.length;

    return NextResponse.json({
      authors: data,
      added: authorsToInsert.length,
      skipped,
      ...(skipped > 0 && {
        warning: `Only ${authorsToInsert.length} of ${authors.length} authors added — limit is ${limits.maxAuthors}.`,
      }),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to add authors" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const authorId = searchParams.get("authorId");

    if (!authorId) {
      return NextResponse.json(
        { error: "authorId is required" },
        { status: 400 },
      );
    }

    // Verify author belongs to user
    const { data: author, error: fetchError } = await supabase
      .from("user_content_authors")
      .select("id, source, group_id")
      .eq("id", authorId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !author) {
      return NextResponse.json({ error: "Author not found" }, { status: 404 });
    }

    // Block deletion of authors in imported groups
    if (author.source === "list_import") {
      return NextResponse.json(
        { error: "Cannot remove authors from imported lists." },
        { status: 403 },
      );
    }

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(supabase, user.id, 1);
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    // Delete the author
    const { error: deleteError } = await supabase
      .from("user_content_authors")
      .delete()
      .eq("id", authorId)
      .eq("user_id", user.id);

    if (deleteError) {
      return NextResponse.json(
        { error: "Failed to remove author" },
        { status: 500 },
      );
    }

    // Increment daily ops
    await incrementDailyAuthorOps(supabase, user.id, 1);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to remove author" },
      { status: 500 },
    );
  }
}
