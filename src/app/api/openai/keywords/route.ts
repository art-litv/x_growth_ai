import { NextResponse } from "next/server";
import { generateKeywordSuggestions } from "@/lib/openai/client";

export async function POST(request: Request) {
  try {
    const { description } = await request.json();

    if (!description) {
      return NextResponse.json(
        { error: "Description is required" },
        { status: 400 }
      );
    }

    const keywords = await generateKeywordSuggestions(description);
    return NextResponse.json({ keywords });
  } catch (error) {
    console.error("Failed to generate keywords:", error);
    return NextResponse.json(
      { error: "Failed to generate keywords" },
      { status: 500 }
    );
  }
}
