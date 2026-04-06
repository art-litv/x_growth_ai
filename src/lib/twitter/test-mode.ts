import type { SupabaseClient } from "@supabase/supabase-js";

export const MOCK_TWITTER_ACCESS_TOKEN = "__mock_twitter_access_token__";

export interface TwitterTestUserContext {
  id: string;
  email: string | null;
  full_name: string | null;
  is_test_user: boolean;
  twitter_username: string | null;
  twitter_name: string | null;
  twitter_id: string | null;
  onboarding_completed: boolean | null;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 15);
}

function stableId(seed: string, prefix: string) {
  let hash = 0;

  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }

  return `${prefix}-${Math.abs(hash).toString(36)}`;
}

function getEmailHandle(email: string | null) {
  return email?.split("@")[0] || "e2e_user";
}

export async function getTwitterTestUserContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<TwitterTestUserContext | null> {
  const { data } = await supabase
    .from("users")
    .select(
      "id, email, full_name, is_test_user, twitter_username, twitter_name, twitter_id, onboarding_completed",
    )
    .eq("id", userId)
    .single<TwitterTestUserContext>();

  if (!data?.is_test_user) {
    return null;
  }

  return data;
}

export function isMockTwitterToken(token: string | null | undefined) {
  return token === MOCK_TWITTER_ACCESS_TOKEN;
}

export function buildMockTwitterIdentity(
  context: Pick<
    TwitterTestUserContext,
    "id" | "email" | "full_name" | "twitter_username" | "twitter_name" | "twitter_id"
  >,
  preferredUsername?: string,
) {
  const fallbackUsername = slugify(getEmailHandle(context.email)) || "e2e_user";
  const username =
    preferredUsername ||
    context.twitter_username ||
    `mock_${fallbackUsername}`.slice(0, 15);
  const name = context.twitter_name || context.full_name || "E2E Test User";
  const id = context.twitter_id || stableId(context.id, "mock-user");

  return {
    id,
    username,
    name,
    description: `Mock X profile for ${name}`,
    avatar: "",
    followersCount: 4200,
    followingCount: 128,
  };
}

export async function ensureMockTwitterConnection(
  supabase: SupabaseClient,
  userId: string,
  preferredUsername?: string,
) {
  const context = await getTwitterTestUserContext(supabase, userId);
  if (!context) {
    return null;
  }

  const identity = buildMockTwitterIdentity(context, preferredUsername);

  await supabase
    .from("users")
    .update({
      twitter_username: identity.username,
      twitter_id: identity.id,
      twitter_name: identity.name,
      twitter_description: identity.description,
      twitter_avatar: identity.avatar,
      twitter_oauth_state: null,
      twitter_oauth_verifier: null,
      twitter_character_limit: 25000,
      is_blue_verified: true,
    })
    .eq("id", userId);

  return identity;
}

export function getMockTwitterProfile(
  context: TwitterTestUserContext,
  requestedUsername?: string,
) {
  const identity = buildMockTwitterIdentity(context, requestedUsername);

  return {
    id: identity.id,
    username: identity.username,
    name: identity.name,
    description: identity.description,
    avatar: identity.avatar,
    followersCount: identity.followersCount,
    followingCount: identity.followingCount,
  };
}

function buildMockAuthor(seed: string, label: string) {
  const username = slugify(label) || stableId(seed, "author");

  return {
    id: stableId(seed, "author"),
    username,
    userName: username,
    name: label,
    avatar: "",
    avatar_url: null as string | null,
    profilePicture: "",
    description: `Mock author profile for ${label}`,
    followersCount: 1000 + username.length * 137,
    followers_count: 1000 + username.length * 137,
    followers: 1000 + username.length * 137,
    profile_url: `https://x.com/${username}`,
  };
}

export function getMockFollowing(context: TwitterTestUserContext) {
  const identity = buildMockTwitterIdentity(context);

  return [
    buildMockAuthor(`${identity.username}-1`, "Mock Growth Builder"),
    buildMockAuthor(`${identity.username}-2`, "Mock Product Marketer"),
    buildMockAuthor(`${identity.username}-3`, "Mock Founder Notes"),
    buildMockAuthor(`${identity.username}-4`, "Mock AI Operator"),
  ];
}

export function getMockAuthorPosts(username: string) {
  return [
    `${username} mock post about building repeatable content systems.`,
    `${username} mock post about turning feedback into product loops.`,
    `${username} mock post about shipping distribution experiments weekly.`,
  ];
}

export function getMockLists(context: TwitterTestUserContext) {
  const identity = buildMockTwitterIdentity(context);

  return [
    {
      id: stableId(`${identity.username}-builders`, "list"),
      name: "Mock Builders",
      description: "Deterministic list for end-to-end tests.",
      member_count: 4,
      created_at: new Date("2026-01-01T10:00:00.000Z").toISOString(),
    },
    {
      id: stableId(`${identity.username}-operators`, "list"),
      name: "Mock Operators",
      description: "Second deterministic list for test flows.",
      member_count: 4,
      created_at: new Date("2026-01-02T10:00:00.000Z").toISOString(),
    },
  ];
}

export function getMockListMembers(listId: string) {
  return [
    buildMockAuthor(`${listId}-1`, "Mock SaaS Founder"),
    buildMockAuthor(`${listId}-2`, "Mock Growth Engineer"),
    buildMockAuthor(`${listId}-3`, "Mock Community Lead"),
    buildMockAuthor(`${listId}-4`, "Mock Research Analyst"),
  ].map((author) => ({
    id: author.id,
    twitter_user_id: author.id,
    username: author.username,
    name: author.name,
    avatar_url: author.avatar_url,
    description: author.description,
    followers_count: author.followers_count,
    profile_url: author.profile_url,
  }));
}

export function getMockRecommendedAuthors(context: TwitterTestUserContext) {
  return getMockFollowing(context).map((author) => ({
    id: author.id,
    twitter_user_id: author.id,
    username: author.username,
    name: author.name,
    avatar_url: author.avatar_url,
    description: author.description,
    followers_count: author.followers_count,
    profile_url: author.profile_url,
  }));
}

export function getMockPopularAccounts(keywords: string[]) {
  const normalizedKeywords = keywords.slice(0, 3);
  const sourceKeywords =
    normalizedKeywords.length > 0 ? normalizedKeywords : ["mock"];

  return sourceKeywords.flatMap((keyword, index) => [
    buildMockAuthor(`${keyword}-${index}-1`, `${keyword} Builder`),
    buildMockAuthor(`${keyword}-${index}-2`, `${keyword} Operator`),
  ]).map((author) => ({
    id: author.id,
    username: author.username,
    name: author.name,
    avatar: author.avatar,
    description: author.description,
  }));
}

function buildMockPost(seed: string, text: string, username: string) {
  const createdAt = new Date("2026-01-01T12:00:00.000Z").toISOString();

  return {
    id: stableId(seed, "tweet"),
    text,
    createdAt,
    created_at: createdAt,
    likeCount: 120,
    retweetCount: 18,
    replyCount: 9,
    viewCount: 2400,
    author: {
      id: stableId(`${seed}-author`, "author"),
      userName: username,
      name: username.replace(/_/g, " "),
      profilePicture: "",
      description: `Mock timeline author ${username}`,
      followers: 3200,
      following: 180,
    },
    user: {
      id: stableId(`${seed}-author`, "author"),
      screen_name: username,
      name: username.replace(/_/g, " "),
      profile_image_url: "",
      followers_count: 3200,
    },
  };
}

export function getMockTimelineTweets(username: string, limit = 10) {
  return [
    buildMockPost(
      `${username}-1`,
      `${username} mock timeline post about testing social workflows safely.`,
      username,
    ),
    buildMockPost(
      `${username}-2`,
      `${username} mock timeline post about repeatable content systems.`,
      username,
    ),
    buildMockPost(
      `${username}-3`,
      `${username} mock timeline post about analytics-driven writing.`,
      username,
    ),
  ].slice(0, limit);
}

export function getMockSearchTweets(query: string, limit = 10) {
  const username = slugify(query) || "mock_topic";

  return [
    buildMockPost(
      `${query}-1`,
      `Mock result for "${query}" with a strong hook and clear takeaway.`,
      username,
    ),
    buildMockPost(
      `${query}-2`,
      `Another mock post for "${query}" focused on distribution lessons.`,
      username,
    ),
    buildMockPost(
      `${query}-3`,
      `Third mock post for "${query}" that stays safe for end-to-end tests.`,
      username,
    ),
  ].slice(0, limit);
}

export function createMockTweetResult(text: string, seed = text) {
  return {
    id: stableId(seed, "tweet"),
    text,
  };
}
