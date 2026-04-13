import { TwitterApi } from "twitter-api-v2";
import { extractTweetText } from "@/lib/twitter/post-media";
import {
  getMockTimelineTweets,
  isMockTwitterToken,
} from "@/lib/twitter/test-mode";

const MAX_TWITTER_LIST_FETCH_POSTS = 7;

/**
 * Create a private Twitter list.
 * Returns the created list's ID.
 */
export async function createPrivateTwitterList(
  accessToken: string,
  name: string,
  description?: string,
): Promise<string> {
  if (isMockTwitterToken(accessToken)) {
    return `mock-list-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  }

  const client = new TwitterApi(accessToken);
  const suffix = " (CG)";
  const maxLen = 25;
  const truncatedName = name.slice(0, maxLen - suffix.length);
  const listName = `${truncatedName}${suffix}`;
  const result = await client.v2.createList({
    name: listName,
    description,
    private: true,
  });
  return result.data.id;
}

/**
 * Add members to a Twitter list. Processes sequentially to respect rate limits.
 */
export async function addMembersToTwitterList(
  accessToken: string,
  listId: string,
  userIds: string[],
): Promise<void> {
  if (isMockTwitterToken(accessToken)) {
    return;
  }

  const client = new TwitterApi(accessToken);
  for (const userId of userIds) {
    try {
      await client.v2.addListMember(listId, userId);
    } catch (error) {
      console.error(
        `[lists] Failed to add member ${userId} to list ${listId}:`,
        error,
      );
    }
  }
}

/**
 * Remove a member from a Twitter list.
 */
export async function removeMemberFromTwitterList(
  accessToken: string,
  listId: string,
  userId: string,
): Promise<void> {
  if (isMockTwitterToken(accessToken)) {
    return;
  }

  const client = new TwitterApi(accessToken);
  await client.v2.removeListMember(listId, userId);
}

/**
 * Delete a Twitter list.
 */
export async function deleteTwitterList(
  accessToken: string,
  listId: string,
): Promise<void> {
  if (isMockTwitterToken(accessToken)) {
    return;
  }

  const client = new TwitterApi(accessToken);
  await client.v2.removeList(listId);
}

/**
 * Get a unique list name for the user by checking their existing owned lists.
 * If the desired name already exists, appends (2), (3), etc.
 */
export async function getUniqueListName(
  accessToken: string,
  twitterUserId: string,
  desiredName: string,
): Promise<string> {
  if (isMockTwitterToken(accessToken)) {
    return desiredName;
  }

  const response = await fetch(
    `https://api.twitter.com/2/users/${twitterUserId}/owned_lists?list.fields=name`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!response.ok) {
    // If we can't fetch lists, just use the desired name
    console.error("[lists] Failed to fetch owned lists:", response.status);
    return desiredName;
  }

  const data = await response.json();
  const existingNames = new Set(
    (data.data || []).map((l: { name: string }) => l.name.toLowerCase()),
  );

  if (!existingNames.has(desiredName.toLowerCase())) {
    return desiredName;
  }

  let counter = 2;
  while (existingNames.has(`${desiredName} (${counter})`.toLowerCase())) {
    counter++;
  }
  return `${desiredName} (${counter})`;
}

type ListMemberRecord = {
  id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
};

/**
 * Fetch all members from a private Twitter list using the official API v2.
 */
export async function fetchPrivateListMembers(
  accessToken: string,
  listId: string,
): Promise<ListMemberRecord[]> {
  if (isMockTwitterToken(accessToken)) {
    return [];
  }

  const allMembers: ListMemberRecord[] = [];
  let paginationToken: string | null = null;

  do {
    const url = new URL(`https://api.twitter.com/2/lists/${listId}/members`);
    url.searchParams.set(
      "user.fields",
      "profile_image_url,description,public_metrics,username",
    );
    url.searchParams.set("max_results", "100");

    if (paginationToken) {
      url.searchParams.set("pagination_token", paginationToken);
    }

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        `Twitter list members error: ${response.status} ${
          data && typeof data === "object" && "detail" in data
            ? String(data.detail)
            : "unknown error"
        }`,
      );
    }

    const members =
      data &&
      typeof data === "object" &&
      Array.isArray((data as { data?: unknown[] }).data)
        ? ((data as { data: Array<Record<string, unknown>> }).data ?? [])
        : [];

    for (const member of members) {
      allMembers.push({
        id: String(member.id ?? ""),
        username: String(member.username ?? ""),
        name: String(member.name ?? ""),
        avatar_url:
          typeof member.profile_image_url === "string"
            ? member.profile_image_url
            : null,
        description:
          typeof member.description === "string" ? member.description : null,
        followers_count:
          typeof member.public_metrics === "object" &&
          member.public_metrics !== null &&
          "followers_count" in member.public_metrics &&
          typeof member.public_metrics.followers_count === "number"
            ? member.public_metrics.followers_count
            : 0,
      });
    }

    paginationToken =
      data &&
      typeof data === "object" &&
      "meta" in data &&
      typeof data.meta === "object" &&
      data.meta !== null &&
      "next_token" in data.meta &&
      typeof data.meta.next_token === "string"
        ? data.meta.next_token
        : null;
  } while (paginationToken);

  return allMembers;
}

/**
 * Fetch members from a public Twitter list using the unofficial twitterapi.io API.
 */
export async function fetchListMembersUnofficial(
  apiKey: string,
  listId: string,
): Promise<ListMemberRecord[]> {
  const allMembers: ListMemberRecord[] = [];

  let cursor: string | null = null;
  let hasMore = true;

  while (hasMore) {
    const url = new URL("https://api.twitterapi.io/twitter/list/members");
    url.searchParams.set("list_id", listId);
    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    const response = await fetch(url.toString(), {
      headers: { "X-API-Key": apiKey },
    });

    const data = await response.json();

    if (!response.ok || data.status === "error") {
      throw new Error(
        `twitterapi.io list members error: ${response.status} ${data.msg || "unknown error"}`,
      );
    }

    const members = Array.isArray(data.members) ? data.members : [];

    for (const member of members) {
      allMembers.push({
        id: member.id || "",
        username: member.userName || "",
        name: member.name || "",
        avatar_url: member.profilePicture || null,
        description: member.description || null,
        followers_count: member.followers || 0,
      });
    }

    cursor = data.next_cursor || null;
    hasMore = Boolean(data.has_next_page && cursor);
  }

  return allMembers;
}

/**
 * Fetch tweets from a public Twitter list using the unofficial twitterapi.io API.
 * Used for public reference lists that don't require user authentication.
 */
export async function fetchListTweetsUnofficial(
  apiKey: string,
  listId: string,
): Promise<
  Array<{
    id: string;
    text: string;
    createdAt: string;
    author: {
      id: string;
      userName: string;
      name: string;
      profilePicture: string;
      followers: number;
    };
  }>
> {
  const url = new URL("https://api.twitterapi.io/twitter/list/tweets_timeline");
  url.searchParams.set("list_id", listId);

  const response = await fetch(url.toString(), {
    headers: { "X-API-Key": apiKey },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `twitterapi.io list tweets error: ${response.status} ${body}`,
    );
  }

  const data = await response.json();
  const tweets = data.tweets || data.data || data.results || [];

  if (!Array.isArray(tweets)) return [];

  return tweets.slice(0, MAX_TWITTER_LIST_FETCH_POSTS).map(
    (tweet: {
      id?: string;
      text?: string;
      full_text?: string;
      createdAt?: string;
      created_at?: string;
      author?: {
        id?: string;
        userName?: string;
        name?: string;
        profilePicture?: string;
        followers?: number;
      };
      user?: {
        id?: string;
        screen_name?: string;
        name?: string;
        profile_image_url?: string;
        followers_count?: number;
      };
    }) => ({
      id: tweet.id || "",
      text: extractTweetText(tweet),
      createdAt:
        tweet.createdAt || tweet.created_at || new Date().toISOString(),
      author: {
        id: tweet.author?.id || tweet.user?.id || "",
        userName: tweet.author?.userName || tweet.user?.screen_name || "",
        name: tweet.author?.name || tweet.user?.name || "",
        profilePicture:
          tweet.author?.profilePicture || tweet.user?.profile_image_url || "",
        followers: tweet.author?.followers || tweet.user?.followers_count || 0,
      },
    }),
  );
}

/**
 * Fetch tweets from a Twitter list using the official API v2.
 * Returns tweets mapped to the format expected by processTweets().
 */
export async function fetchListTweets(
  accessToken: string,
  listId: string,
): Promise<
  Array<{
    id: string;
    text: string;
    createdAt: string;
    author: {
      id: string;
      userName: string;
      name: string;
      profilePicture: string;
      followers: number;
    };
  }>
> {
  if (isMockTwitterToken(accessToken)) {
    return getMockTimelineTweets(listId, 3).map((tweet) => ({
      id: tweet.id,
      text: tweet.text,
      createdAt: tweet.createdAt,
      author: {
        id: tweet.author.id,
        userName: tweet.author.userName,
        name: tweet.author.name,
        profilePicture: tweet.author.profilePicture,
        followers: tweet.author.followers,
      },
    }));
  }

  const client = new TwitterApi(accessToken);

  const result = await client.v2.listTweets(listId, {
    max_results: MAX_TWITTER_LIST_FETCH_POSTS,
    "tweet.fields": ["created_at", "public_metrics", "author_id"],
    "user.fields": [
      "profile_image_url",
      "description",
      "public_metrics",
      "username",
    ],
    expansions: ["author_id"],
  });

  return result.tweets.map((tweet) => {
    const author = result.includes.userById(tweet.author_id || "");
    return {
      id: tweet.id,
      text: tweet.text,
      createdAt: tweet.created_at || new Date().toISOString(),
      author: {
        id: author?.id || tweet.author_id || "",
        userName: author?.username || "",
        name: author?.name || "",
        profilePicture: author?.profile_image_url || "",
        followers: author?.public_metrics?.followers_count || 0,
      },
    };
  });
}
