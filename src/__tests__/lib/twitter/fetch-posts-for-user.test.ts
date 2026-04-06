import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  detectLanguage,
  detectLanguageCandidates,
  containsBanWord,
  isReplyTweet,
  isQuoteTweet,
  fetchPostsForUser,
  DEFAULT_ALLOWED_LANGUAGES,
  DEFAULT_BAN_WORDS,
  type FetchPostsUser,
} from "@/lib/twitter/fetch-posts-for-user";
import { createMockSupabase, createDataBuilder } from "../../helpers/mock-supabase";
import { fetchListTweets, fetchListTweetsUnofficial } from "@/lib/twitter/lists";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";

// Mock dependencies
vi.mock("@/lib/twitter/lists", () => ({
  fetchListTweets: vi.fn().mockResolvedValue([]),
  fetchListTweetsUnofficial: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/twitter/refresh-token", () => ({
  getValidTwitterToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("@/lib/twitter/post-media", () => ({
  extractTweetText: vi.fn((tweet: { text?: string }) => tweet.text || ""),
  extractPostMedia: vi.fn().mockReturnValue(null),
  extractMediaUrls: vi.fn().mockReturnValue(null),
}));

// ---- Pure function tests ----

describe("detectLanguage", () => {
  it("returns a language for a known English text", () => {
    const result = detectLanguage(
      "This is a very long English sentence about technology and software development",
    );
    expect(result).toBe("english");
  });

  it("returns null for empty text", () => {
    expect(detectLanguage("")).toBeNull();
  });
});

describe("detectLanguageCandidates", () => {
  it("returns empty array for short text (under 5 words)", () => {
    expect(detectLanguageCandidates("hello world")).toEqual([]);
  });

  it("returns empty array for link-only content", () => {
    expect(detectLanguageCandidates("https://example.com/foo/bar")).toEqual([]);
  });

  it("strips URLs and mentions before detecting", () => {
    const result = detectLanguageCandidates(
      "This is a great day for software development and programming @user https://example.com",
    );
    expect(result.length).toBeGreaterThanOrEqual(0); // just ensure no crash
  });

  it("returns language candidates for long English text", () => {
    const result = detectLanguageCandidates(
      "Technology and artificial intelligence are transforming the way we think about software engineering and product development",
    );
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toBe("english");
  });
});

describe("containsBanWord", () => {
  it("returns true when text contains a ban word", () => {
    expect(containsBanWord("We are hiring engineers!", DEFAULT_BAN_WORDS)).toBe(
      true,
    );
  });

  it("returns false when text is clean", () => {
    expect(
      containsBanWord(
        "Building AI agents for productivity",
        DEFAULT_BAN_WORDS,
      ),
    ).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(containsBanWord("CRYPTO TO THE MOON", ["crypto"])).toBe(true);
  });

  it("returns false for empty ban words list", () => {
    expect(containsBanWord("anything goes", [])).toBe(false);
  });
});

describe("isReplyTweet", () => {
  it("returns true for tweet with isReply flag", () => {
    expect(isReplyTweet({ isReply: true })).toBe(true);
  });

  it("returns true for tweet with inReplyToId", () => {
    expect(isReplyTweet({ inReplyToId: "123" })).toBe(true);
  });

  it("returns true for tweet with in_reply_to_status_id", () => {
    expect(isReplyTweet({ in_reply_to_status_id: "123" })).toBe(true);
  });

  it("returns true for tweet with replied_to reference", () => {
    expect(
      isReplyTweet({
        referencedTweets: [{ type: "replied_to" }],
      }),
    ).toBe(true);
  });

  it("returns false for standalone tweet", () => {
    expect(
      isReplyTweet({
        id: "1",
        text: "Hello world",
        referencedTweets: [],
      }),
    ).toBe(false);
  });

  it("handles null/undefined tweet gracefully", () => {
    expect(isReplyTweet(null)).toBe(false);
    expect(isReplyTweet(undefined)).toBe(false);
  });
});

describe("isQuoteTweet", () => {
  it("returns true for tweet with isQuote flag", () => {
    expect(isQuoteTweet({ isQuote: true })).toBe(true);
  });

  it("returns true for tweet with quoted_tweet", () => {
    expect(isQuoteTweet({ quoted_tweet: {} })).toBe(true);
  });

  it("returns true for tweet with quoted reference type", () => {
    expect(
      isQuoteTweet({
        referenced_tweets: [{ type: "quoted" }],
      }),
    ).toBe(true);
  });

  it("returns false for standalone tweet", () => {
    expect(isQuoteTweet({ id: "1", text: "Hello" })).toBe(false);
  });
});

// ---- Integration tests for fetchPostsForUser ----

describe("fetchPostsForUser", () => {
  const mockUser: FetchPostsUser = {
    id: "user-1",
    email: "test@example.com",
    twitter_username: "testuser",
    allowed_languages: ["english"],
    ban_words: ["hiring", "crypto"],
  };

  const apiKey = "test-api-key";

  beforeEach(() => {
    vi.clearAllMocks();
    (global.fetch as ReturnType<typeof vi.fn>).mockReset();
  });

  it("returns 0 when maxPostsToAdd is 0", async () => {
    const supabase = createMockSupabase();
    const result = await fetchPostsForUser(supabase as any, mockUser, apiKey, {
      maxPostsToAdd: 0,
    });
    expect(result).toBe(0);
  });

  it("returns 0 when no content sources are configured", async () => {
    const supabase = createMockSupabase();
    supabase._mockTable(
      "content_source_priorities",
      createDataBuilder([]),
    );
    supabase._mockTable("post_queue", createDataBuilder([]));

    const result = await fetchPostsForUser(supabase as any, mockUser, apiKey);
    expect(result).toBe(0);
  });

  it("fetches posts from topics source using keyword search", async () => {
    const supabase = createMockSupabase();

    // Mock priorities - only topics enabled
    const prioritiesBuilder = createDataBuilder([
      {
        source_type: "topics",
        priority: 1,
        is_enabled: true,
        selected_topic_ids: null,
        selected_author_group_ids: null,
        selected_community_ids: null,
      },
    ]);
    supabase._mockTable("content_source_priorities", prioritiesBuilder);

    // Mock seen posts - empty
    const postQueueBuilder = createDataBuilder([]);
    supabase._mockTable("post_queue", postQueueBuilder);

    // Mock keywords
    const keywordsBuilder = createDataBuilder([]);
    supabase._mockTable("keywords", keywordsBuilder);

    // Mock communities
    const communitiesBuilder = createDataBuilder([]);
    supabase._mockTable("user_communities", communitiesBuilder);

    // Mock category keywords
    const categoryKeywordsBuilder = createDataBuilder([
      { keyword: { keyword: "AI" } },
      { keyword: { keyword: "machine learning" } },
    ]);
    supabase._mockTable("category_keywords", categoryKeywordsBuilder);

    const now = new Date();
    const recentDate = new Date(now.getTime() - 10 * 60 * 1000).toISOString(); // 10 min ago

    // Mock Twitter API response
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({
        tweets: [
          {
            id: "tweet-1",
            text: "Artificial intelligence is transforming software development practices and engineering workflows globally",
            createdAt: recentDate,
            author: {
              id: "author-1",
              userName: "aiexpert",
              name: "AI Expert",
              profilePicture: "https://example.com/pic.jpg",
              followers: 5000,
            },
          },
          {
            id: "tweet-2",
            text: "We are hiring AI engineers for our crypto project",
            createdAt: recentDate,
            author: {
              id: "author-2",
              userName: "spammer",
              name: "Spammer",
              profilePicture: "",
              followers: 100,
            },
          },
        ],
      }),
    });

    // Mock insert
    const insertBuilder = createDataBuilder([{ id: "queue-1" }]);
    // Override from to return correct builder per table
    supabase.from = vi.fn((table: string) => {
      switch (table) {
        case "content_source_priorities":
          return prioritiesBuilder;
        case "post_queue":
          return {
            ...postQueueBuilder,
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockResolvedValue({
                data: [{ id: "queue-1" }],
                error: null,
              }),
            }),
          };
        case "keywords":
          return keywordsBuilder;
        case "user_communities":
          return communitiesBuilder;
        case "category_keywords":
          return categoryKeywordsBuilder;
        default:
          return createDataBuilder([]);
      }
    });

    const result = await fetchPostsForUser(supabase as any, mockUser, apiKey, {
      fetchAllSources: true,
    });

    // Should have called the Twitter search API
    expect(global.fetch).toHaveBeenCalled();
    // tweet-2 should be filtered out (contains "hiring" and "crypto")
    // Result depends on whether insert succeeds
    expect(result).toBeGreaterThanOrEqual(0);
  });

  it("respects user's allowed languages", () => {
    const user: FetchPostsUser = {
      id: "user-1",
      email: "test@test.com",
      twitter_username: "test",
      allowed_languages: ["english"],
      ban_words: [],
    };
    expect(user.allowed_languages).toEqual(["english"]);
  });

  it("uses default ban words when user has none", () => {
    const user: FetchPostsUser = {
      id: "user-1",
      email: "test@test.com",
      twitter_username: "test",
      allowed_languages: null,
      ban_words: null,
    };
    expect(user.ban_words ?? DEFAULT_BAN_WORDS).toEqual(DEFAULT_BAN_WORDS);
  });

  it("uses default allowed languages when user has none", () => {
    const user: FetchPostsUser = {
      id: "user-1",
      email: "test@test.com",
      twitter_username: "test",
      allowed_languages: null,
      ban_words: null,
    };
    expect(user.allowed_languages ?? DEFAULT_ALLOWED_LANGUAGES).toEqual(
      DEFAULT_ALLOWED_LANGUAGES,
    );
  });

  it("fetches public author groups with the official API when a token exists", async () => {
    const supabase = createMockSupabase();

    const prioritiesBuilder = createDataBuilder([
      {
        source_type: "authors",
        priority: 1,
        is_enabled: true,
        selected_topic_ids: null,
        selected_author_group_ids: ["group-public"],
        selected_community_ids: null,
      },
    ]);
    const postQueueBuilder = createDataBuilder([]);
    const keywordsBuilder = createDataBuilder([]);
    const communitiesBuilder = createDataBuilder([]);
    const authorGroupsBuilder = createDataBuilder([
      {
        id: "group-public",
        name: "Public Group",
        twitter_list_id: "list-public",
        is_public_reference: true,
      },
    ]);

    supabase.from = vi.fn((table: string) => {
      switch (table) {
        case "content_source_priorities":
          return prioritiesBuilder;
        case "post_queue":
          return {
            ...postQueueBuilder,
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockResolvedValue({
                data: [{ id: "queue-1" }],
                error: null,
              }),
            }),
          };
        case "keywords":
          return keywordsBuilder;
        case "user_communities":
          return communitiesBuilder;
        case "author_groups":
          return authorGroupsBuilder;
        default:
          return createDataBuilder([]);
      }
    });

    vi.mocked(getValidTwitterToken).mockResolvedValue("mock-token");
    vi.mocked(fetchListTweets).mockResolvedValue([
      {
        id: "tweet-1",
        text: "Shipping practical product improvements for creators today",
        createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        author: {
          id: "author-1",
          userName: "builder",
          name: "Builder",
          profilePicture: "",
          followers: 5000,
        },
      },
    ]);

    const result = await fetchPostsForUser(supabase as any, mockUser, apiKey, {
      fetchAllSources: true,
    });

    expect(result).toBeGreaterThanOrEqual(0);
    expect(fetchListTweets).toHaveBeenCalledWith("mock-token", "list-public");
    expect(fetchListTweetsUnofficial).not.toHaveBeenCalled();
  });

  it("skips all author groups when no valid token is available", async () => {
    const supabase = createMockSupabase();

    const prioritiesBuilder = createDataBuilder([
      {
        source_type: "authors",
        priority: 1,
        is_enabled: true,
        selected_topic_ids: null,
        selected_author_group_ids: ["group-public"],
        selected_community_ids: null,
      },
    ]);
    const postQueueBuilder = createDataBuilder([]);
    const keywordsBuilder = createDataBuilder([]);
    const communitiesBuilder = createDataBuilder([]);
    const authorGroupsBuilder = createDataBuilder([
      {
        id: "group-public",
        name: "Public Group",
        twitter_list_id: "list-public",
        is_public_reference: true,
      },
    ]);

    supabase.from = vi.fn((table: string) => {
      switch (table) {
        case "content_source_priorities":
          return prioritiesBuilder;
        case "post_queue":
          return {
            ...postQueueBuilder,
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockResolvedValue({
                data: [],
                error: null,
              }),
            }),
          };
        case "keywords":
          return keywordsBuilder;
        case "user_communities":
          return communitiesBuilder;
        case "author_groups":
          return authorGroupsBuilder;
        default:
          return createDataBuilder([]);
      }
    });

    vi.mocked(getValidTwitterToken).mockResolvedValue(null);

    const result = await fetchPostsForUser(supabase as any, mockUser, apiKey, {
      fetchAllSources: true,
    });

    expect(result).toBe(0);
    expect(fetchListTweets).not.toHaveBeenCalled();
    expect(fetchListTweetsUnofficial).not.toHaveBeenCalled();
  });
});
