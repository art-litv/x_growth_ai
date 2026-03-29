import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

const DEFAULT_ALLOWED_LANGUAGES = ["english"];
const DEFAULT_BAN_WORDS = [
  "hiring",
  "crypto",
  "job post",
  "giveaway",
  "airdrop",
  "web3",
];

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const { data, error } = await supabase
    .from("users")
    .select("allowed_languages, ban_words")
    .eq("id", accountUserId)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    allowed_languages: data?.allowed_languages || DEFAULT_ALLOWED_LANGUAGES,
    ban_words: data?.ban_words || DEFAULT_BAN_WORDS,
  });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const body = await request.json();
  const { allowed_languages, ban_words } = body;

  const updates: Record<string, string[]> = {};

  if (Array.isArray(allowed_languages)) {
    updates.allowed_languages = allowed_languages;
  }

  if (Array.isArray(ban_words)) {
    updates.ban_words = ban_words;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", accountUserId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, ...updates });
}
