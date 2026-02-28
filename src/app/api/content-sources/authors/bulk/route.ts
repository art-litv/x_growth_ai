import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  checkDailyAuthorOps,
  incrementDailyAuthorOps,
} from "@/lib/plans/limits";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { removeMemberFromTwitterList } from "@/lib/twitter/lists";

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { authorIds } = body as { authorIds: string[] };

    if (!authorIds || !Array.isArray(authorIds) || authorIds.length === 0) {
      return NextResponse.json(
        { error: "authorIds array is required" },
        { status: 400 },
      );
    }

    if (authorIds.length > 100) {
      return NextResponse.json(
        { error: "Maximum 100 authors per bulk delete" },
        { status: 400 },
      );
    }

    // Fetch all matching authors in one query, verify ownership
    const { data: authors, error: fetchError } = await supabase
      .from("user_content_authors")
      .select("id, source, group_id, twitter_user_id")
      .in("id", authorIds)
      .eq("user_id", user.id);

    if (fetchError || !authors || authors.length === 0) {
      return NextResponse.json(
        { error: "No matching authors found" },
        { status: 404 },
      );
    }

    // Reject authors in public reference groups
    if (authors.some((a) => a.group_id)) {
      const groupIds = [
        ...new Set(authors.map((a) => a.group_id).filter(Boolean)),
      ];
      const { data: groups } = await supabase
        .from("author_groups")
        .select("id, is_public_reference")
        .in("id", groupIds as string[]);

      const publicGroupIds = new Set(
        (groups || []).filter((g) => g.is_public_reference).map((g) => g.id),
      );

      if (authors.some((a) => a.group_id && publicGroupIds.has(a.group_id))) {
        return NextResponse.json(
          { error: "Cannot delete authors from public reference groups" },
          { status: 403 },
        );
      }
    }

    // Check daily ops limit
    const dailyCheck = await checkDailyAuthorOps(
      supabase,
      user.id,
      authors.length,
    );
    if (!dailyCheck.allowed) {
      return NextResponse.json(
        { error: "Daily limit reached. Please try again tomorrow." },
        { status: 429 },
      );
    }

    // Single bulk delete
    const matchedIds = authors.map((a) => a.id);
    const { error: deleteError } = await supabase
      .from("user_content_authors")
      .delete()
      .in("id", matchedIds)
      .eq("user_id", user.id);

    if (deleteError) {
      return NextResponse.json(
        { error: "Failed to delete authors" },
        { status: 500 },
      );
    }

    // For list_import authors: sync removal to CG Twitter list (fire-and-forget)
    const listImportAuthors = authors.filter(
      (a) => a.source === "list_import" && a.group_id && a.twitter_user_id,
    );
    if (listImportAuthors.length > 0) {
      const groupIds = [
        ...new Set(listImportAuthors.map((a) => a.group_id).filter(Boolean)),
      ];
      // Fire-and-forget: sync removals to Twitter lists
      (async () => {
        try {
          const { data: grps } = await supabase
            .from("author_groups")
            .select("id, twitter_list_id")
            .in("id", groupIds as string[])
            .eq("user_id", user.id);

          if (!grps) return;
          const groupMap = new Map(
            grps
              .filter((g) => g.twitter_list_id)
              .map((g) => [g.id, g.twitter_list_id!]),
          );

          const accessToken = await getValidTwitterToken(user.id);
          if (!accessToken) return;

          for (const author of listImportAuthors) {
            const listId = groupMap.get(author.group_id!);
            if (listId && author.twitter_user_id) {
              removeMemberFromTwitterList(
                accessToken,
                listId,
                author.twitter_user_id,
              ).catch(console.error);
            }
          }
        } catch (err) {
          console.error("[bulk/DELETE] Failed to sync removals to Twitter:", err);
        }
      })();
    }

    // Increment daily ops with total count
    await incrementDailyAuthorOps(supabase, user.id, matchedIds.length);

    return NextResponse.json({ success: true, deleted: matchedIds.length });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete authors" },
      { status: 500 },
    );
  }
}
