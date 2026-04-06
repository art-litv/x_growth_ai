import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  POST_AI_EDIT_LIMIT_MESSAGE,
  POST_AI_IMAGE_LIMIT_MESSAGE,
  POST_CONTENT_REGEN_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";

const mockGenerateText = vi.fn();
const mockGenerateImageWithGemini = vi.fn();
const mockGenerateSinglePostWithGemini = vi.fn();
const mockGetUserSettings = vi.fn();
const mockGetCategory = vi.fn();
const mockCreateTwitterClient = vi.fn();
const mockIncrementPostCount = vi.fn();
const mockUploadFileToGemini = vi.fn();
const mockUploadFileToXAI = vi.fn();
const mockDeleteFileFromXAI = vi.fn();
const mockGetPostGenerationCapacity = vi.fn();
const mockHasPostGenerationCapacity = vi.fn();
const mockFormatPostGenerationLimitMessage = vi.fn();

type BuilderResult = {
  data: unknown;
  error: unknown;
};

type MockBuilder = {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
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
  single: ReturnType<typeof vi.fn>;
  then: (resolve: (value: BuilderResult) => unknown) => Promise<unknown>;
};

type MockSupabase = {
  auth: {
    getUser: ReturnType<typeof vi.fn>;
  };
  from: ReturnType<typeof vi.fn>;
  rpc: ReturnType<typeof vi.fn>;
};

let mockSupabase: MockSupabase;

function createBuilder(options: {
  singleResult?: BuilderResult;
  thenResult?: BuilderResult;
}): MockBuilder {
  const builder = {} as MockBuilder;

  [
    "select",
    "insert",
    "update",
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
    builder[method as keyof MockBuilder] = vi.fn().mockReturnValue(
      builder,
    ) as ReturnType<typeof vi.fn>;
  });

  builder.single = vi
    .fn()
    .mockResolvedValue(options.singleResult ?? { data: null, error: null });
  builder.then = (resolve: (value: BuilderResult) => unknown) =>
    Promise.resolve(
      options.thenResult ?? { data: [], error: null },
    ).then(resolve);

  return builder;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockImplementation(async () => mockSupabase),
}));

vi.mock("@/lib/gemini/client", () => ({
  generateImageWithGemini: (...args: unknown[]) =>
    mockGenerateImageWithGemini(...args),
  generateSinglePostWithGemini: (...args: unknown[]) =>
    mockGenerateSinglePostWithGemini(...args),
  uploadFileToGemini: (...args: unknown[]) => mockUploadFileToGemini(...args),
}));

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => mockGenerateText(...args),
}));

vi.mock("@/lib/ai/models", () => ({
  primaryModel: { modelId: "grok-test-primary" },
  fallbackModel: { modelId: "grok-test-fallback" },
}));

vi.mock("@/lib/supabase/queries/settings", () => ({
  getUserSettings: (...args: unknown[]) => mockGetUserSettings(...args),
}));

vi.mock("@/lib/supabase/queries/categories", () => ({
  getCategory: (...args: unknown[]) => mockGetCategory(...args),
}));

vi.mock("@/lib/twitter/client", () => ({
  createTwitterClient: (...args: unknown[]) => mockCreateTwitterClient(...args),
}));

vi.mock("@/lib/plans/limits", () => ({
  incrementPostCount: (...args: unknown[]) => mockIncrementPostCount(...args),
}));

vi.mock("@/lib/ai/xai-tools", () => ({
  uploadFileToXAI: (...args: unknown[]) => mockUploadFileToXAI(...args),
  deleteFileFromXAI: (...args: unknown[]) => mockDeleteFileFromXAI(...args),
}));

vi.mock("@/lib/posts/generation-capacity", () => ({
  getPostGenerationCapacity: (...args: unknown[]) =>
    mockGetPostGenerationCapacity(...args),
  hasPostGenerationCapacity: (...args: unknown[]) =>
    mockHasPostGenerationCapacity(...args),
  formatPostGenerationLimitMessage: (...args: unknown[]) =>
    mockFormatPostGenerationLimitMessage(...args),
}));

describe("post AI generation limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();

    mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1" } },
          error: null,
        }),
      },
      from: vi.fn(),
      rpc: vi.fn(),
    };

    mockGenerateImageWithGemini.mockResolvedValue("https://cdn.test/image.png");
    mockGenerateText.mockResolvedValue({ text: "Edited content" });
    mockGenerateSinglePostWithGemini.mockResolvedValue({
      title: "Generated title",
      content: "Generated content",
    });
    mockGetUserSettings.mockResolvedValue({ post_prompt: "Base prompt" });
    mockGetCategory.mockResolvedValue({
      id: "category-1",
      name: "Growth",
      description: null,
      category_keywords: [],
      category_followers: [],
    });
    mockCreateTwitterClient.mockReturnValue({
      getTrendingByKeyword: vi.fn().mockResolvedValue([]),
      getUserTimeline: vi.fn().mockResolvedValue([]),
    });
    mockIncrementPostCount.mockResolvedValue(1);
    mockUploadFileToGemini.mockResolvedValue(null);
    mockUploadFileToXAI.mockResolvedValue("xai-file-1");
    mockDeleteFileFromXAI.mockResolvedValue(undefined);
    mockGetPostGenerationCapacity.mockResolvedValue({
      monthlyPostCount: 10,
      pendingScheduledPostCount: 5,
      maxPostsPerMonth: 60,
    });
    mockHasPostGenerationCapacity.mockReturnValue(true);
    mockFormatPostGenerationLimitMessage.mockReturnValue(
      "Monthly post limit reached",
    );
    process.env.TWITTER_BEARER_TOKEN = "test-token";
  });

  it("returns 403 when AI image generation was already used for the post", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          singleResult: {
            data: { id: "post-1", ai_image_generation_count: 1 },
            error: null,
          },
        });
      }
      return createBuilder({});
    });

    const { POST } = await import("@/app/api/posts/generate/image/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/image", {
        method: "POST",
        body: JSON.stringify({
          postId: "post-1",
          postContent: "Post content",
        }),
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: POST_AI_IMAGE_LIMIT_MESSAGE,
      code: "AI_IMAGE_LIMIT_REACHED",
    });
    expect(mockGenerateImageWithGemini).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("persists generated AI image server-side and returns the updated count", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          singleResult: {
            data: { id: "post-1", ai_image_generation_count: 0 },
            error: null,
          },
        });
      }
      return createBuilder({});
    });
    mockSupabase.rpc.mockResolvedValue({
      data: [{ ai_image_generation_count: 1 }],
      error: null,
    });

    const { POST } = await import("@/app/api/posts/generate/image/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/image", {
        method: "POST",
        body: JSON.stringify({
          postId: "post-1",
          postContent: "Post content",
          customPrompt: "Create a clean product image",
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      imageUrl: "https://cdn.test/image.png",
      aiImageGenerationCount: 1,
    });
    expect(mockSupabase.rpc).toHaveBeenCalledWith(
      "apply_post_ai_image_generation",
      expect.objectContaining({
        p_post_id: "post-1",
        p_user_id: "user-1",
        p_image_url: "https://cdn.test/image.png",
      }),
    );
  });

  it("supports legacy image requests without postId by resolving the post from content", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          thenResult: {
            data: [{ id: "post-legacy-1", ai_image_generation_count: 0 }],
            error: null,
          },
        });
      }
      return createBuilder({});
    });
    mockSupabase.rpc.mockResolvedValue({
      data: [{ ai_image_generation_count: 1 }],
      error: null,
    });

    const { POST } = await import("@/app/api/posts/generate/image/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/image", {
        method: "POST",
        body: JSON.stringify({
          postContent: "Legacy post content",
          customPrompt: "Create a clean product image",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith(
      "apply_post_ai_image_generation",
      expect.objectContaining({
        p_post_id: "post-legacy-1",
        p_user_id: "user-1",
      }),
    );
  });

  it("returns 400 for image generation when neither postId nor resolvable content is provided", async () => {
    const { POST } = await import("@/app/api/posts/generate/image/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/image", {
        method: "POST",
        body: JSON.stringify({
          customPrompt: "Create a clean product image",
        }),
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: "Post ID is required",
    });
  });

  it("returns 403 when AI edit was already used for the post", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          singleResult: {
            data: { id: "post-1", ai_edit_count: 1 },
            error: null,
          },
        });
      }
      return createBuilder({});
    });

    const { POST } = await import("@/app/api/posts/ai-edit/route");
    const response = await POST(
      new Request("http://localhost/api/posts/ai-edit", {
        method: "POST",
        body: JSON.stringify({
          postId: "post-1",
          content: "Post content",
          instruction: "Make it shorter",
        }),
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: POST_AI_EDIT_LIMIT_MESSAGE,
      code: "AI_EDIT_LIMIT_REACHED",
    });
    expect(mockGenerateText).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("persists AI edits server-side and returns the updated count", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          singleResult: {
            data: { id: "post-1", ai_edit_count: 0 },
            error: null,
          },
        });
      }
      return createBuilder({});
    });
    mockSupabase.rpc.mockResolvedValue({
      data: [{ ai_edit_count: 1 }],
      error: null,
    });

    const { POST } = await import("@/app/api/posts/ai-edit/route");
    const response = await POST(
      new Request("http://localhost/api/posts/ai-edit", {
        method: "POST",
        body: JSON.stringify({
          postId: "post-1",
          content: "Post content",
          instruction: "Make it shorter",
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      content: "Edited content",
      aiEditCount: 1,
    });
    expect(mockSupabase.rpc).toHaveBeenCalledWith(
      "apply_post_ai_edit",
      expect.objectContaining({
        p_post_id: "post-1",
        p_user_id: "user-1",
        p_content: "Edited content",
      }),
    );
  });

  it("supports legacy AI edit requests without postId by resolving the post from content", async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          thenResult: {
            data: [{ id: "post-legacy-1", ai_edit_count: 0 }],
            error: null,
          },
        });
      }
      return createBuilder({});
    });
    mockSupabase.rpc.mockResolvedValue({
      data: [{ ai_edit_count: 1 }],
      error: null,
    });

    const { POST } = await import("@/app/api/posts/ai-edit/route");
    const response = await POST(
      new Request("http://localhost/api/posts/ai-edit", {
        method: "POST",
        body: JSON.stringify({
          content: "Legacy post content",
          instruction: "Make it shorter",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith(
      "apply_post_ai_edit",
      expect.objectContaining({
        p_post_id: "post-legacy-1",
        p_user_id: "user-1",
      }),
    );
  });

  it("emits a regeneration limit event before calling Grok again", async () => {
    let generatedPostsCall = 0;

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "users") {
        return createBuilder({
          singleResult: {
            data: {
              is_blue_verified: false,
              twitter_username: "growthuser",
              is_test_user: true,
            },
            error: null,
          },
        });
      }

      if (table === "generated_posts") {
        generatedPostsCall += 1;

        if (generatedPostsCall === 1) {
          return createBuilder({
            thenResult: {
              data: [
                {
                  id: "post-1",
                  title: "Existing title",
                  content_regeneration_count: 1,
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

        return createBuilder({
          thenResult: { data: [], error: null },
        });
      }

      if (table === "category_documents") {
        return createBuilder({
          thenResult: { data: [], error: null },
        });
      }

      return createBuilder({});
    });

    const { POST } = await import("@/app/api/posts/generate/scheduled/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/scheduled", {
        method: "POST",
        body: JSON.stringify({
          posts: [
            {
              id: "post-1",
              categoryId: "category-1",
              categoryName: "Growth",
              scheduledDate: "2026-04-06T10:00:00.000Z",
            },
          ],
        }),
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('"type":"limit_reached"');
    expect(body).toContain(POST_CONTENT_REGEN_LIMIT_MESSAGE);
    expect(mockGenerateSinglePostWithGemini).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("emits a limit event before regeneration when monthly usage plus pending posts is over the cap", async () => {
    mockHasPostGenerationCapacity.mockReturnValue(false);
    mockFormatPostGenerationLimitMessage.mockReturnValue(
      "Pending scheduled posts already reserve your remaining quota.",
    );

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === "generated_posts") {
        return createBuilder({
          thenResult: {
            data: [
              {
                id: "post-1",
                title: "Existing title",
                content_regeneration_count: 0,
              },
            ],
            error: null,
          },
        });
      }

      return createBuilder({});
    });

    const { POST } = await import("@/app/api/posts/generate/scheduled/route");
    const response = await POST(
      new Request("http://localhost/api/posts/generate/scheduled", {
        method: "POST",
        body: JSON.stringify({
          posts: [
            {
              id: "post-1",
              categoryId: "category-1",
              categoryName: "Growth",
              scheduledDate: "2026-04-06T10:00:00.000Z",
            },
          ],
        }),
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('"type":"limit_reached"');
    expect(body).toContain(
      "Pending scheduled posts already reserve your remaining quota.",
    );
    expect(mockGenerateSinglePostWithGemini).not.toHaveBeenCalled();
    expect(mockIncrementPostCount).not.toHaveBeenCalled();
  });
});
