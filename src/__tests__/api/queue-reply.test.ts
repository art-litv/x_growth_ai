import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockReplyToTweet = vi.fn();
const mockMarkPostAsReacted = vi.fn();
const mockRecordActivity = vi.fn();

const postQueueUpdateEq = vi.fn().mockResolvedValue({ error: null });
const postQueueUpdate = vi.fn(() => ({
  eq: postQueueUpdateEq,
}));

const mockSupabase: {
  auth: { getUser: typeof mockGetUser };
  from: (table: string) => { update: typeof postQueueUpdate };
} = {
  auth: { getUser: mockGetUser },
  from: vi.fn((table: string) => {
    if (table === "post_queue") {
      return {
        update: postQueueUpdate,
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  }),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/supabase/queries/queue", () => ({
  markPostAsReacted: vi.fn((...args) => mockMarkPostAsReacted(...args)),
}));

vi.mock("@/lib/supabase/queries/activities", () => ({
  recordActivity: vi.fn((...args) => mockRecordActivity(...args)),
}));

vi.mock("@/lib/twitter/refresh-token", () => ({
  getValidTwitterToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("@/lib/twitter/client", () => ({
  TwitterClient: class MockTwitterClient {
    async replyToTweet(...args: unknown[]) {
      return mockReplyToTweet(...args);
    }
  },
}));

describe("POST /api/queue/reply", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockReplyToTweet.mockResolvedValue({
      id: "reply-tweet-1",
      text: "@author thanks for the insight",
    });
    postQueueUpdateEq.mockResolvedValue({ error: null });
  });

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/queue/reply/route");
    const request = new Request("http://localhost/api/queue/reply", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reply: "@author nice post",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(401);
    expect(mockMarkPostAsReacted).not.toHaveBeenCalled();
    expect(mockRecordActivity).not.toHaveBeenCalled();
  });

  it("marks the queue item as reacted and stores the reply tweet id", async () => {
    const { POST } = await import("@/app/api/queue/reply/route");
    const request = new Request("http://localhost/api/queue/reply", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reply: "@author nice post",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(data).toEqual({
      success: true,
      replyTweetId: "reply-tweet-1",
      replyText: "@author thanks for the insight",
    });
    expect(mockReplyToTweet).toHaveBeenCalledWith("tw-1", "@author nice post");
    expect(mockMarkPostAsReacted).toHaveBeenCalledWith(
      expect.anything(),
      "post-1",
      "liked",
    );
    expect(postQueueUpdate).toHaveBeenCalledWith({
      user_reply_tweet_id: "reply-tweet-1",
    });
    expect(postQueueUpdateEq).toHaveBeenCalledWith("id", "post-1");
  });

  it("does not record daily goal activity for replies", async () => {
    const { POST } = await import("@/app/api/queue/reply/route");
    const request = new Request("http://localhost/api/queue/reply", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reply: "@author nice post",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mockRecordActivity).not.toHaveBeenCalled();
  });
});
