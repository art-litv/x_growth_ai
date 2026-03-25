import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock server createClient
const mockGetUser = vi.fn();
const mockSupabase: any = {
  auth: { getUser: mockGetUser },
  from: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/supabase/queries/queue", () => ({
  markPostAsReacted: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/supabase/queries/activities", () => ({
  recordActivity: vi.fn().mockResolvedValue(undefined),
  deleteActivity: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/twitter/refresh-token", () => ({
  getValidTwitterToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("@/lib/twitter/client", () => ({
  TwitterClient: class MockTwitterClient {
    async likeTweet() { return { liked: true }; }
    async unlikeTweet() { return undefined; }
  },
}));

import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import {
  recordActivity,
  deleteActivity,
} from "@/lib/supabase/queries/activities";

describe("POST /api/queue/react", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });

    // Mock post_queue from query
    const chainable: any = {};
    ["select", "eq", "single"].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({
      data: { source_keyword: "AI, tech" },
      error: null,
    });
    mockSupabase.from = vi.fn().mockReturnValue(chainable);
  });

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/queue/react/route");
    const request = new Request("http://localhost/api/queue/react", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reaction: "like",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it("handles like reaction", async () => {
    const { POST } = await import("@/app/api/queue/react/route");
    const request = new Request("http://localhost/api/queue/react", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reaction: "like",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(markPostAsReacted).toHaveBeenCalledWith(
      expect.anything(),
      "post-1",
      "liked",
    );
    expect(recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "like",
      "tw-1",
      expect.any(Array),
    );
  });

  it("handles skip reaction", async () => {
    const { POST } = await import("@/app/api/queue/react/route");
    const request = new Request("http://localhost/api/queue/react", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reaction: "skip",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(markPostAsReacted).toHaveBeenCalledWith(
      expect.anything(),
      "post-1",
      "skipped",
    );
    expect(recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "skip",
      "tw-1",
      [],
    );
  });

  it("handles unlike reaction", async () => {
    const { POST } = await import("@/app/api/queue/react/route");
    const request = new Request("http://localhost/api/queue/react", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reaction: "unlike",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(deleteActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "like",
      "tw-1",
    );
  });

  it("extracts tags from source_keyword on like", async () => {
    const { POST } = await import("@/app/api/queue/react/route");
    const request = new Request("http://localhost/api/queue/react", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        reaction: "like",
      }),
    });

    await POST(request);

    expect(recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "like",
      "tw-1",
      ["ai", "tech"],
    );
  });
});
