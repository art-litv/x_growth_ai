import { vi } from "vitest";

type QueryResult = { data: unknown; error: unknown; count?: number };
type QueryBuilder = {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  neq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  not: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  gt: ReturnType<typeof vi.fn>;
  lte: ReturnType<typeof vi.fn>;
  lt: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
};

export function createMockQueryBuilder(
  defaultResult: QueryResult = { data: [], error: null },
): QueryBuilder {
  const builder: QueryBuilder = {} as QueryBuilder;

  const chainMethods = [
    "select",
    "insert",
    "update",
    "upsert",
    "delete",
    "eq",
    "neq",
    "in",
    "not",
    "gte",
    "gt",
    "lte",
    "lt",
    "order",
    "limit",
  ];

  for (const method of chainMethods) {
    builder[method as keyof QueryBuilder] = vi
      .fn()
      .mockReturnValue(builder) as ReturnType<typeof vi.fn>;
  }

  builder.single = vi.fn().mockResolvedValue(defaultResult);
  builder.maybeSingle = vi.fn().mockResolvedValue(defaultResult);

  // Make the builder thenable so it resolves to defaultResult
  Object.assign(builder, {
    then: (resolve: (value: QueryResult) => void) =>
      Promise.resolve(defaultResult).then(resolve),
  });

  return builder;
}

export interface MockSupabaseClient {
  from: ReturnType<typeof vi.fn>;
  rpc: ReturnType<typeof vi.fn>;
  auth: {
    getUser: ReturnType<typeof vi.fn>;
  };
  _tables: Map<string, QueryBuilder>;
  _mockTable: (tableName: string, builder: QueryBuilder) => void;
}

export function createMockSupabase(): MockSupabaseClient {
  const tables = new Map<string, QueryBuilder>();

  const mockSupabase: MockSupabaseClient = {
    from: vi.fn((tableName: string) => {
      if (tables.has(tableName)) {
        return tables.get(tableName);
      }
      return createMockQueryBuilder();
    }),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "test-user-id" } },
        error: null,
      }),
    },
    _tables: tables,
    _mockTable: (tableName: string, builder: QueryBuilder) => {
      tables.set(tableName, builder);
    },
  };

  return mockSupabase;
}

/**
 * Create a builder that resolves to specific data for common query patterns.
 */
export function createDataBuilder(data: unknown, error: unknown = null) {
  const result = { data, error };
  const builder = createMockQueryBuilder(result);

  // Override then to always resolve with latest result
  Object.assign(builder, {
    then: (resolve: (value: QueryResult) => void) =>
      Promise.resolve(result).then(resolve),
  });

  return builder;
}
