import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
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

    // Trim to what's allowed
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
