import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteFileFromXAI, uploadFileToXAI } from "@/lib/ai/xai-tools";
import {
  generateSinglePostWithGemini,
  uploadFileToGemini,
} from "@/lib/gemini/client";
import { incrementPostCount } from "@/lib/plans/limits";
import {
  getPostGenerationCapacity,
  hasPostGenerationCapacity,
} from "@/lib/posts/generation-capacity";
import { createTwitterClient } from "@/lib/twitter/client";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/gemini/client", () => ({
  generateSinglePostWithGemini: vi.fn(),
  uploadFileToGemini: vi.fn(),
}));

vi.mock("@/lib/ai/xai-tools", () => ({
  uploadFileToXAI: vi.fn(),
  deleteFileFromXAI: vi.fn(),
}));

vi.mock("@/lib/twitter/client", () => ({
  createTwitterClient: vi.fn(),
}));

vi.mock("@/lib/plans/limits", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/plans/limits")>(
      "@/lib/plans/limits",
    );
  return {
    ...actual,
    incrementPostCount: vi.fn(),
  };
});

vi.mock("@/lib/posts/generation-capacity", () => ({
  getPostGenerationCapacity: vi.fn(),
  hasPostGenerationCapacity: vi.fn(),
}));

type QueryResult = {
  data: unknown;
  error: unknown;
  count?: number | null;
};

type MockBuilder = {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  neq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  not: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  gt: ReturnType<typeof vi.fn>;
  lte: ReturnType<typeof vi.fn>;
  lt: ReturnType<typeof vi.fn>;
  or: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  then: (resolve: (value: QueryResult) => unknown) => Promise<unknown>;
};

type MockSupabase = {
  from: ReturnType<typeof vi.fn>;
  storage: {
    from: ReturnType<typeof vi.fn>;
  };
};

function createBuilder(options: {
  thenResult?: QueryResult | (() => QueryResult);
  singleResult?: QueryResult | (() => QueryResult);
  onUpdate?: (payload: Record<string, unknown>) => void;
}) {
  const builder = {} as MockBuilder;
  const resolveValue = (
    value: QueryResult | (() => QueryResult) | undefined,
    fallback: QueryResult,
  ) => (typeof value === "function" ? value() : value) ?? fallback;

  [
    "select",
    "insert",
    "delete",
    "eq",
    "neq",
    "in",
    "not",
    "gte",
    "gt",
    "lte",
    "lt",
    "or",
    "order",
    "limit",
  ].forEach((method) => {
    builder[method] = vi.fn().mockReturnValue(builder);
  });

  builder.update = vi.fn((payload: Record<string, unknown>) => {
    options.onUpdate?.(payload);
    return builder;
  });

  builder.single = vi
    .fn()
    .mockImplementation(() =>
      Promise.resolve(
        resolveValue(options.singleResult, { data: null, error: null }),
      ),
    );

  builder.then = (resolve: (value: QueryResult) => unknown) =>
    Promise.resolve(
      resolveValue(options.thenResult, { data: [], error: null }),
    ).then(resolve);

  return builder;
}

describe("generate-posts cron usage limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    process.env.TWITTER_BEARER_TOKEN = "test-bearer-token";

    vi.mocked(uploadFileToGemini).mockResolvedValue(null);
    vi.mocked(uploadFileToXAI).mockResolvedValue("xai-file-1");
    vi.mocked(deleteFileFromXAI).mockResolvedValue(undefined);
    vi.mocked(createTwitterClient).mockReturnValue({
      getTrendingByKeyword: vi.fn().mockResolvedValue([{ text: "trend post" }]),
      getUserTimeline: vi.fn().mockResolvedValue([]),
    } as ReturnType<typeof createTwitterClient>);
    vi.mocked(generateSinglePostWithGemini).mockResolvedValue({
      title: "Generated title",
      content: "Generated content",
    });
    vi.mocked(getPostGenerationCapacity).mockResolvedValue({
      monthlyPostCount: 119,
      pendingScheduledPostCount: 1,
      maxPostsPerMonth: 120,
    });
    vi.mocked(hasPostGenerationCapacity).mockReturnValue(true);
    vi.mocked(incrementPostCount).mockResolvedValue(120);
  });

  it("increments monthly usage after a generated post and blocks further generation at the plan cap", async () => {
    const updatePayloads: Record<string, unknown>[] = [];
    let generatedPostsCall = 0;

    vi.mocked(getPostGenerationCapacity)
      .mockResolvedValueOnce({
        monthlyPostCount: 119,
        pendingScheduledPostCount: 1,
        maxPostsPerMonth: 120,
      })
      .mockResolvedValueOnce({
        monthlyPostCount: 120,
        pendingScheduledPostCount: 1,
        maxPostsPerMonth: 120,
      });
    vi.mocked(hasPostGenerationCapacity)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);

    const mockSupabase: MockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "generated_posts") {
          generatedPostsCall += 1;

          if (generatedPostsCall === 1) {
            return createBuilder({
              thenResult: {
                data: [
                  {
                    id: "post-1",
                    user_id: "user-1",
                    category_id: "category-1",
                    scheduled_date: "2026-04-04T10:00:00.000Z",
                    schedule_run_id: null,
                  },
                  {
                    id: "post-2",
                    user_id: "user-1",
                    category_id: "category-1",
                    scheduled_date: "2026-04-04T11:00:00.000Z",
                    schedule_run_id: null,
                  },
                ],
                error: null,
              },
            });
          }

          if (generatedPostsCall === 2) {
            return createBuilder({
              thenResult: {
                data: [],
                error: null,
              },
            });
          }

          if (generatedPostsCall === 3) {
            return createBuilder({
              singleResult: { data: { id: "post-1" }, error: null },
            });
          }

          if (generatedPostsCall === 4) {
            return createBuilder({
              thenResult: { data: [], error: null },
            });
          }

          if (generatedPostsCall === 5) {
            return createBuilder({
              thenResult: { data: [], error: null },
            });
          }

          if (generatedPostsCall === 6) {
            return createBuilder({
              thenResult: { data: null, error: null },
              onUpdate: (payload) => updatePayloads.push(payload),
            });
          }

          if (generatedPostsCall === 7) {
            return createBuilder({
              singleResult: { data: { id: "post-2" }, error: null },
            });
          }

          return createBuilder({
            thenResult: { data: null, error: null },
            onUpdate: (payload) => updatePayloads.push(payload),
          });
        }

        if (table === "categories") {
          return createBuilder({
            singleResult: {
              data: {
                id: "category-1",
                name: "AI",
                description: "AI posts",
                category_keywords: [{ keyword: { keyword: "ai" } }],
                category_followers: [],
              },
              error: null,
            },
          });
        }

        if (table === "category_documents") {
          return createBuilder({
            thenResult: { data: [], error: null },
          });
        }

        if (table === "user_settings") {
          return createBuilder({
            singleResult: {
              data: {
                post_prompt: null,
                default_tone_of_voice: null,
              },
              error: null,
            },
          });
        }

        if (table === "users") {
          return createBuilder({
            singleResult: {
              data: {
                is_blue_verified: false,
                twitter_username: "tester",
                is_suspended: false,
              },
              error: null,
            },
          });
        }

        return createBuilder({});
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          download: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      },
    };

    vi.mocked(createClient).mockReturnValue(
      mockSupabase as unknown as ReturnType<typeof createClient>,
    );

    const { POST } = await import("@/app/api/cron/generate-posts/route");

    const response = await POST(
      new Request("http://localhost/api/cron/generate-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    const data = await response.json();

    expect(data).toMatchObject({
      message: "Generation complete",
      generated: 1,
      total: 2,
    });
    expect(getPostGenerationCapacity).toHaveBeenCalledTimes(2);
    expect(generateSinglePostWithGemini).toHaveBeenCalledTimes(1);
    expect(incrementPostCount).toHaveBeenCalledTimes(1);
    expect(updatePayloads).toEqual([
      {
        title: "Generated title",
        content: "Generated content",
        tags: ["ai"],
      },
      {
        status: "failed",
      },
    ]);
  });

  it("refuses generation immediately when the user is already at the monthly post cap", async () => {
    const updatePayloads: Record<string, unknown>[] = [];
    let generatedPostsCall = 0;

    vi.mocked(getPostGenerationCapacity).mockResolvedValue({
      monthlyPostCount: 120,
      pendingScheduledPostCount: 1,
      maxPostsPerMonth: 120,
    });
    vi.mocked(hasPostGenerationCapacity).mockReturnValue(false);

    const mockSupabase: MockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "generated_posts") {
          generatedPostsCall += 1;

          if (generatedPostsCall === 1) {
            return createBuilder({
              thenResult: {
                data: [
                  {
                    id: "post-1",
                    user_id: "user-1",
                    category_id: "category-1",
                    scheduled_date: "2026-04-04T10:00:00.000Z",
                    schedule_run_id: null,
                  },
                ],
                error: null,
              },
            });
          }

          if (generatedPostsCall === 2) {
            return createBuilder({
              thenResult: { data: [], error: null },
            });
          }

          if (generatedPostsCall === 3) {
            return createBuilder({
              singleResult: { data: { id: "post-1" }, error: null },
            });
          }

          return createBuilder({
            thenResult: { data: null, error: null },
            onUpdate: (payload) => updatePayloads.push(payload),
          });
        }

        return createBuilder({});
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          download: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      },
    };

    vi.mocked(createClient).mockReturnValue(
      mockSupabase as unknown as ReturnType<typeof createClient>,
    );

    const { POST } = await import("@/app/api/cron/generate-posts/route");

    const response = await POST(
      new Request("http://localhost/api/cron/generate-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    const data = await response.json();

    expect(data).toMatchObject({
      message: "Generation complete",
      generated: 0,
      total: 1,
    });
    expect(generateSinglePostWithGemini).not.toHaveBeenCalled();
    expect(incrementPostCount).not.toHaveBeenCalled();
    expect(updatePayloads).toEqual([{ status: "failed" }]);
  });
});
