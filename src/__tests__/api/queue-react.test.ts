import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock server createClient
const mockGetUser = vi.fn();
const mockSupabase: {
  auth: { getUser: typeof mockGetUser };
  from: (table: string) => {
    select: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    single: ReturnType<typeof vi.fn>;
  };
} = {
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
}));

import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

describe("POST /api/queue/react", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });

    // Mock post_queue from query
    const chainable: {
      select: ReturnType<typeof vi.fn>;
      eq: ReturnType<typeof vi.fn>;
      single: ReturnType<typeof vi.fn>;
    } = {
      select: vi.fn(),
      eq: vi.fn(),
      single: vi.fn(),
    };
    chainable.select.mockReturnValue(chainable);
    chainable.eq.mockReturnValue(chainable);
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
        reaction: "skip",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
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

  it("handles dislike reaction", async () => {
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

  it("rejects like reaction", async () => {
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

    expect(response.status).toBe(400);
    expect(data.error).toBe("Only skip reactions are supported");
  });
});
