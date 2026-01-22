import { NextResponse } from "next/server";
import { generateKeywordSuggestions } from "@/lib/openai/client";

export async function POST(request: Request) {
  try {
    const { communities } = await request.json();

    if (
      !communities ||
      !Array.isArray(communities) ||
      communities.length === 0
    ) {
      return NextResponse.json(
        { error: "Communities array is required" },
        { status: 400 },
      );
    }

    const keywords = await generateKeywordSuggestions(communities);
    return NextResponse.json({ keywords });
  } catch (error) {
    console.error("Failed to generate keywords:", error);
    return NextResponse.json(
      { error: "Failed to generate keywords" },
      { status: 500 },
    );
  }
}
