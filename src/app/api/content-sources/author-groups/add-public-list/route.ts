import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  countAuthorGroups,
} from "@/lib/plans/limits";
import { fetchListMembersUnofficial } from "@/lib/twitter/lists";
import {
  getMockListMembers,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";
import {
  checkImportAllowed,
  incrementImportQuota,
} from "@/lib/authors/import-quota";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    const body = await request.json();
    const { twitterListId, name, authorCount } = body as {
      twitterListId: string;
      name: string;
      authorCount: number;
    };

    if (
      !twitterListId ||
      !name?.trim() ||
      !Number.isInteger(authorCount) ||
      authorCount < 0
    ) {
      return NextResponse.json(
        { error: "twitterListId, name, and authorCount are required" },
        { status: 400 },
      );
    }

    // Check if this public list is already added
    const { data: existing } = await supabase
      .from("author_groups")
      .select("id")
      .eq("user_id", user.id)
      .eq("twitter_list_id", twitterListId)
      .eq("is_public_reference", true)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "This public list is already added" },
        { status: 409 },
      );
    }

    // Enforce author group limit (counts all group types)
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );

    const currentGroupCount = await countAuthorGroups(supabase, user.id);
    if (currentGroupCount >= limits.maxAuthorGroups) {
      return NextResponse.json(
        {
          error: `Author group limit reached (${limits.maxAuthorGroups}). Remove a group to add another.`,
          code: "LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    // Fetch members from the public list — no author limit enforced
    const allMembers = testUserContext
      ? getMockListMembers(twitterListId)
      : await (async () => {
          const apiKey = process.env.TWITTER_API_KEY;
          if (!apiKey) {
            throw new Error("Twitter API key not configured");
          }

          try {
            return await fetchListMembersUnofficial(apiKey, twitterListId);
          } catch (e) {
            console.error(
              "[add-public-list] Failed to fetch public list members via twitterapi.io:",
              e,
            );
            throw e;
          }
        })();

    const uniqueFetchedAuthorIds = Array.from(
      new Set(
        allMembers
          .map((member) => member.id)
          .filter((memberId): memberId is string => Boolean(memberId)),
      ),
    );

    let existingAuthorIds = new Set<string>();
    if (uniqueFetchedAuthorIds.length > 0) {
      const { data: existingAuthors, error: existingAuthorsError } =
        await supabase
          .from("user_content_authors")
          .select("twitter_user_id")
          .eq("user_id", user.id)
          .in("twitter_user_id", uniqueFetchedAuthorIds);

      if (existingAuthorsError) {
        console.error(
          "[add-public-list] Failed to check existing authors:",
          existingAuthorsError,
        );
        return NextResponse.json(
          { error: "Failed to check public author quota" },
          { status: 500 },
        );
      }

      existingAuthorIds = new Set(
        (existingAuthors ?? [])
          .map((author) => author.twitter_user_id)
          .filter(Boolean),
      );
    }

    const netNewAuthorCount = uniqueFetchedAuthorIds.filter(
      (twitterUserId) => !existingAuthorIds.has(twitterUserId),
    ).length;

    const importCheck = await checkImportAllowed(supabase, user.id, {
      authorCount: netNewAuthorCount,
      isPrivate: false,
    });

    if (!importCheck.allowed) {
      console.warn("[add-public-list] Public list import soft limit reached", {
        userId: user.id,
        twitterListId,
        authorCount,
        netNewAuthorCount,
      });
      return NextResponse.json(
        { error: "Unable to add this public list right now." },
        { status: 429 },
      );
    }

    // Insert author_groups row as a public reference
    const { data: group, error: groupError } = await supabase
      .from("author_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        twitter_list_id: twitterListId,
        is_public_reference: true,
        twitter_list_is_own: false,
      })
      .select()
      .single();

    if (groupError) {
      console.error("[add-public-list] Failed to create group:", groupError);
      return NextResponse.json(
        { error: "Failed to add public list" },
        { status: 500 },
      );
    }

    // Store members in user_content_authors — no maxAuthors limit
    let authorsAdded = netNewAuthorCount;
    if (allMembers.length > 0) {
      const authorsToInsert = allMembers.map((m) => ({
        user_id: user.id,
        twitter_user_id: m.id || "",
        username: m.username || "",
        name: m.name || "",
        avatar_url: m.avatar_url || null,
        description: m.description || null,
        followers_count: m.followers_count || 0,
        profile_url: `https://twitter.com/${m.username}`,
        source: "list_import",
        group_id: group.id,
        list_name: name.trim(),
      }));

      const { error: upsertError } = await supabase
        .from("user_content_authors")
        .upsert(authorsToInsert, {
          onConflict: "user_id,twitter_user_id",
        })
        .select();

      if (upsertError) {
        console.error("[add-public-list] Failed to upsert authors:", upsertError);
      }
    }

    if (netNewAuthorCount > 0) {
      await incrementImportQuota(supabase, user.id, {
        type: "public",
        count: netNewAuthorCount,
      });
    }

    return NextResponse.json({
      group,
      authorsAdded,
      membersFetched: allMembers.length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    console.error("[add-public-list] Error:", message, error);
    return NextResponse.json(
      { error: `Failed to add public list: ${message}` },
      { status: 500 },
    );
  }
}
