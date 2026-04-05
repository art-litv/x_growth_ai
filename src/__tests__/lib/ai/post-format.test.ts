import {
  normalizeGeneratedPostText,
  sanitizeGeneratedPost,
  sanitizeGeneratedPosts,
} from "@/lib/ai/post-format";

describe("post-format", () => {
  it("replaces unicode dash characters with plain hyphens", () => {
    expect(
      normalizeGeneratedPostText(
        "A \u2012 B \u2013 C \u2014 D \u2015 E \u2212 F",
      ),
    ).toBe(
      "A - B - C - D - E - F",
    );
  });

  it("trims leading and trailing whitespace", () => {
    expect(normalizeGeneratedPostText("  hello world  ")).toBe(
      "hello world",
    );
  });

  it("sanitizes a single generated post", () => {
    expect(
      sanitizeGeneratedPost({
        title: "AI \u2014 Growth  ",
        content: " First line \u2013 second line ",
      }),
    ).toEqual({
      title: "AI - Growth",
      content: "First line - second line",
    });
  });

  it("sanitizes multiple generated posts", () => {
    expect(
      sanitizeGeneratedPosts([
        {
          title: "One \u2014 Two",
          content: "Alpha \u2013 beta",
        },
        {
          title: "Three \u2015 Four",
          content: "Gamma \u2212 delta",
        },
      ]),
    ).toEqual([
      {
        title: "One - Two",
        content: "Alpha - beta",
      },
      {
        title: "Three - Four",
        content: "Gamma - delta",
      },
    ]);
  });
});
