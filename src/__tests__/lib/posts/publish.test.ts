import { describe, it, expect, vi, beforeEach } from "vitest";

let mockMeShouldThrow = false;
let mockPostTweetShouldThrow = false;

vi.mock("twitter-api-v2", () => {
  return {
    TwitterApi: class MockTwitterApi {
      private token: any;
      v2 = {
        me: async () => {
          if (mockMeShouldThrow) throw new Error("Token expired");
          return { data: { id: "1" } };
        },
      };
      constructor(tokenOrConfig: any) {
        this.token = tokenOrConfig;
      }
      async refreshOAuth2Token() {
        return { accessToken: "new-token", refreshToken: "new-refresh" };
      }
    },
  };
});

vi.mock("@/lib/crypto/tokens", () => ({
  decryptNullable: (v: string | null) => v,
  encryptNullable: (v: string | null) => v,
}));

vi.mock("@/lib/supabase/queries/posts", () => ({
  updateGeneratedPost: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/supabase/queries/activities", () => ({
  recordActivity: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/twitter/client", () => {
  return {
    TwitterClient: class MockTwitterClient {
      async postTweet() {
        if (mockPostTweetShouldThrow) throw new Error("Post failed");
        return { id: "tw-123", text: "posted" };
      }
    },
  };
});

import { publishPost, getValidTokenWithClient } from "@/lib/posts/publish";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";

function createChainableSupabase(singleResult: any = { data: null, error: null }) {
  const chain: any = {};
  ["select", "insert", "update", "delete", "eq", "neq", "not", "gte", "gt", "lte", "lt", "order", "limit"].forEach(
    (m) => { chain[m] = vi.fn().mockReturnValue(chain); },
  );
  chain.single = vi.fn().mockResolvedValue(singleResult);
  chain.then = (resolve: any) => Promise.resolve(singleResult).then(resolve);

  return {
    from: vi.fn().mockReturnValue(chain),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    _chain: chain,
  };
}

describe("getValidTokenWithClient", () => {
  beforeEach(() => {
    mockMeShouldThrow = false;
  });

  it("returns access token when it validates successfully", async () => {
    const supabase = createChainableSupabase({
      data: {
        twitter_access_token_encrypted: "valid-token",
        twitter_refresh_token_encrypted: "refresh-token",
      },
      error: null,
    });

    const token = await getValidTokenWithClient(supabase as any, "user-1");
    expect(token).toBe("valid-token");
  });

  it("returns null when no access token exists", async () => {
    const supabase = createChainableSupabase({
      data: {
        twitter_access_token_encrypted: null,
        twitter_refresh_token_encrypted: null,
      },
      error: null,
    });

    const token = await getValidTokenWithClient(supabase as any, "user-1");
    expect(token).toBeNull();
  });

  it("refreshes token when validation fails", async () => {
    mockMeShouldThrow = true;

    const supabase = createChainableSupabase({
      data: {
        twitter_access_token_encrypted: "expired-token",
        twitter_refresh_token_encrypted: "refresh-token",
      },
      error: null,
    });

    const token = await getValidTokenWithClient(supabase as any, "user-1");
    expect(token).toBe("new-token");
  });
});

describe("publishPost", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMeShouldThrow = false;
    mockPostTweetShouldThrow = false;
  });

  it("returns error when no Twitter token available", async () => {
    const supabase = createChainableSupabase({
      data: {
        twitter_access_token_encrypted: null,
        twitter_refresh_token_encrypted: null,
      },
      error: null,
    });

    const result = await publishPost(
      supabase as any,
      "post-1",
      "user-1",
      "Hello world",
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain("not connected");
  });

  it("publishes successfully with pre-validated token", async () => {
    const supabase = createChainableSupabase();

    const result = await publishPost(
      supabase as any,
      "post-1",
      "user-1",
      "Hello world",
      ["ai"],
      null,
      "pre-validated-token",
    );

    expect(result.success).toBe(true);
    expect(result.twitterPostId).toBe("tw-123");
    expect(updateGeneratedPost).toHaveBeenCalledWith(
      expect.anything(),
      "post-1",
      expect.objectContaining({
        status: "published",
        twitter_post_id: "tw-123",
      }),
    );
  });

  it("records activity after successful publish", async () => {
    const supabase = createChainableSupabase();

    await publishPost(
      supabase as any,
      "post-1",
      "user-1",
      "Test content",
      ["tech"],
      null,
      "pre-validated-token",
    );

    expect(recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "post_published",
      "post-1",
      ["tech"],
    );
  });

  it("returns error when Twitter post fails", async () => {
    mockPostTweetShouldThrow = true;

    const supabase = createChainableSupabase();

    const result = await publishPost(
      supabase as any,
      "post-1",
      "user-1",
      "Hello world",
      [],
      null,
      "pre-validated-token",
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain("Failed to post");
  });
});
