import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { getUserPlan } from "@/lib/plans/limits";
import {
  getAuthorImportQuota,
  getPrivateMonthlyImportLimit,
  getPublicMonthlyImportLimit,
} from "@/lib/authors/import-quota";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn().mockResolvedValue("workspace-user-1"),
}));

vi.mock("@/lib/plans/limits", async () => {
  const actual = await vi.importActual<typeof import("@/lib/plans/limits")>(
    "@/lib/plans/limits",
  );
  return {
    ...actual,
    getUserPlan: vi.fn(),
  };
});

vi.mock("@/lib/authors/import-quota", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/authors/import-quota")
  >("@/lib/authors/import-quota");
  return {
    ...actual,
    getAuthorImportQuota: vi.fn(),
    getPrivateMonthlyImportLimit: vi.fn(),
    getPublicMonthlyImportLimit: vi.fn(),
  };
});

vi.mock("@/components/content-sources/authors-page", () => ({
  AuthorsPage: vi.fn(() => null),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

type QueryBuilder = {
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  returns: ReturnType<typeof vi.fn>;
};

function createQueryBuilder(data: unknown[]) {
  const builder = {} as QueryBuilder;

  ["eq", "in", "gte", "order"].forEach((method) => {
    builder[method as keyof Omit<QueryBuilder, "returns">] = vi
      .fn()
      .mockReturnValue(builder);
  });

  builder.returns = vi.fn().mockResolvedValue({
    data,
    error: null,
  });

  return builder;
}

describe("ContentSourcesAuthorsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "pro",
      isAdmin: false,
      subscriptionStatus: "active",
      subscriptionPeriodEnd: null,
      usageResetAt: "2026-05-01T00:00:00.000Z",
      monthlyPostCount: 0,
      planLimitsOverride: null,
    });
    vi.mocked(getAuthorImportQuota).mockResolvedValue({
      userId: "workspace-user-1",
      periodStart: new Date("2026-04-01T00:00:00.000Z"),
      privateAuthorsImported: 25,
      publicAuthorsImported: 180,
    });
    vi.mocked(getPrivateMonthlyImportLimit).mockReturnValue(100);
    vi.mocked(getPublicMonthlyImportLimit).mockReturnValue(1200);

    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1" } },
          error: null,
        }),
      },
      from: vi.fn((table: string) => {
        if (table === "user_content_authors") {
          return {
            select: vi.fn().mockReturnValue(createQueryBuilder([])),
          };
        }
        if (table === "user_communities") {
          return {
            select: vi.fn().mockReturnValue(createQueryBuilder([])),
          };
        }

        throw new Error(`Unexpected table ${table}`);
      }),
    });
  });

  it("passes private and public author import quotas to the authors page client", async () => {
    const { default: AuthorsPage } = await import(
      "@/app/(dashboard)/content-sources/authors/page"
    );

    const render = (await AuthorsPage()) as ReactElement<{
      authorImportQuota: {
        remainingPrivate: number;
        privateMonthlyLimit: number;
        remainingPublic: number;
        publicMonthlyLimit: number;
        resetDate: string;
      };
      initialUserAuthors: unknown[];
      recommendedAuthors: unknown[];
    }>;

    expect(render.props).toMatchObject({
      initialUserAuthors: [],
      recommendedAuthors: [],
      authorImportQuota: {
        remainingPrivate: 75,
        privateMonthlyLimit: 100,
        remainingPublic: 1020,
        publicMonthlyLimit: 1200,
        resetDate: "2026-05-01T00:00:00.000Z",
      },
    });
  });
});
