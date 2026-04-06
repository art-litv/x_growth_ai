import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCreateClient = vi.fn();
const mockGetPostGenerationCapacity = vi.fn();
const mockHasPostGenerationCapacity = vi.fn();
const mockFormatPostGenerationLimitMessage = vi.fn();

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>(
    "next/server",
  );
  return {
    ...actual,
    after: vi.fn(),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}));

vi.mock("@/lib/posts/generation-capacity", () => ({
  getPostGenerationCapacity: (...args: unknown[]) =>
    mockGetPostGenerationCapacity(...args),
  hasPostGenerationCapacity: (...args: unknown[]) =>
    mockHasPostGenerationCapacity(...args),
  formatPostGenerationLimitMessage: (...args: unknown[]) =>
    mockFormatPostGenerationLimitMessage(...args),
}));

describe("POST /api/posts/schedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCreateClient.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1" } },
          error: null,
        }),
      },
      from: vi.fn(),
    });

    mockGetPostGenerationCapacity.mockResolvedValue({
      monthlyPostCount: 60,
      pendingScheduledPostCount: 5,
      maxPostsPerMonth: 60,
    });
    mockHasPostGenerationCapacity.mockReturnValue(false);
    mockFormatPostGenerationLimitMessage.mockReturnValue(
      "You've reached your monthly post limit. Pending scheduled posts already reserve your remaining quota.",
    );
  });

  it("blocks scheduling before creating posts when pending usage already exceeds the monthly cap", async () => {
    const { POST } = await import("@/app/api/posts/schedule/route");

    const response = await POST(
      new Request("http://localhost/api/posts/schedule", {
        method: "POST",
        body: JSON.stringify({
          posts: [
            {
              categoryId: "category-1",
              categoryName: "Growth",
              scheduledDate: "2026-04-06T10:00:00.000Z",
            },
          ],
        }),
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error:
        "You've reached your monthly post limit. Pending scheduled posts already reserve your remaining quota.",
      code: "POST_LIMIT_REACHED",
      remaining: 0,
    });
  });
});
