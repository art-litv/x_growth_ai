import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockMarkPostAsReacted = vi.fn();
const mockRecordActivity = vi.fn();

const mockSupabase = {
  auth: { getUser: mockGetUser },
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

describe("POST /api/queue/mark-replied", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockMarkPostAsReacted.mockResolvedValue(undefined);
  });

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/queue/mark-replied/route");
    const request = new Request("http://localhost/api/queue/mark-replied", {
      method: "POST",
      body: JSON.stringify({ postId: "post-1", twitterPostId: "tw-1" }),
    });

    const response = await POST(request);

    expect(response.status).toBe(401);
    expect(mockMarkPostAsReacted).not.toHaveBeenCalled();
  });

  it("marks the queue item as replied and records comment activity", async () => {
    const { POST } = await import("@/app/api/queue/mark-replied/route");
    const request = new Request("http://localhost/api/queue/mark-replied", {
      method: "POST",
      body: JSON.stringify({ postId: "post-1", twitterPostId: "tw-1" }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
    expect(mockMarkPostAsReacted).toHaveBeenCalledWith(
      expect.anything(),
      "post-1",
      "liked",
    );
    expect(mockRecordActivity).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "comment",
      "tw-1",
    );
  });

  it("records a like activity too when the reply confirmation includes a like", async () => {
    const { POST } = await import("@/app/api/queue/mark-replied/route");
    const request = new Request("http://localhost/api/queue/mark-replied", {
      method: "POST",
      body: JSON.stringify({
        postId: "post-1",
        twitterPostId: "tw-1",
        alsoLiked: true,
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mockRecordActivity).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      "user-1",
      "comment",
      "tw-1",
    );
    expect(mockRecordActivity).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      "user-1",
      "like",
      "tw-1",
    );
  });
});
