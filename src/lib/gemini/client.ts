import { GoogleGenAI } from "@google/genai";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY || "" });

const FALLBACK_MODEL = "gemini-2.0-flash";

async function callGemini(
  model: string,
  systemPrompt: string,
  userPrompt: string,
) {
  console.log(`[generate-posts] running ${model}`);

  return ai.models.generateContent({
    model,
    contents: `${systemPrompt}\n\n${userPrompt}`,
    config: {
      systemInstruction: systemPrompt,
    },
  });
}

export async function generateSinglePostWithGemini(
  customPrompt: string,
  examplePosts: string[],
  tags: string[],
  previousPosts: string[] = [],
  characterLimit: number = 280,
): Promise<{ title: string; content: string }> {
  const previousContext =
    previousPosts.length > 0
      ? `\n\n⚠️ CRITICAL - FORBIDDEN TOPICS ⚠️
The following posts have ALREADY been published. You MUST NOT create posts about the same topics, concepts, tips, techniques, or ideas - even if worded differently:

${previousPosts.map((p, i) => `${i + 1}. "${p}"`).join("\n\n")}

RULES:
- If a previous post discusses a specific programming concept (e.g., nullish coalescing, destructuring, async/await), you CANNOT write about that concept again
- If a previous post gives a specific tip, you CANNOT give a similar tip
- The new post MUST be about a COMPLETELY DIFFERENT subject matter
- Semantic similarity is NOT allowed - different wording of the same idea is still a duplicate
- When in doubt, pick an entirely different topic area`
      : "";

  const lengthGuidance =
    characterLimit > 280
      ? `- (A MUST) You can write longer posts (up to ${characterLimit.toLocaleString()} characters MAX) - take advantage of this for detailed insights`
      : `- (A MUST) Keep posts concise (SPECIFICALLY under ${characterLimit} characters)`;

  const systemPrompt = `${customPrompt}\n\nBest practices for X posts:
${lengthGuidance}
- Use hooks to grab attention
- Add value or insights
- Encourage engagement with questions or calls to action
- Be authentic and conversational
- Use relevant keywords naturally: ${tags.join(", ")}`;

  const userPrompt = `Based on these trending/recent posts as inspiration:\n\n${examplePosts
    .map((p, i) => `${i + 1}. ${p}`)
    .join(
      "\n\n",
    )}${previousContext}\n\nGenerate 1 unique, engaging X post. Also generate a short title (3-5 words) that summarizes the post's main idea.\n\nReturn ONLY valid JSON in this exact format: { "title": "...", "content": "..." }`;

  // Save full prompt to .logs directory (dev only)
  if (process.env.NODE_ENV === "development") {
    try {
      const logsDir = join(process.cwd(), ".logs");
      mkdirSync(logsDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `prompt-${timestamp}.txt`;
      const fullPrompt = `=== SYSTEM PROMPT ===\n${systemPrompt}\n\n=== USER PROMPT ===\n${userPrompt}`;

      writeFileSync(join(logsDir, filename), fullPrompt, "utf-8");
    } catch (logError) {
      console.error("[gemini] Failed to save prompt log:", logError);
    }
  }

  let response;
  try {
    response = await callGemini(
      "gemini-3-pro-preview",
      systemPrompt,
      userPrompt,
    );
  } catch (error: unknown) {
    const isOverloaded =
      (error as { status?: number }).status === 503 ||
      (error instanceof Error && error.message?.includes("503"));
    if (!isOverloaded) {
      throw error;
    }
    response = await callGemini(FALLBACK_MODEL, systemPrompt, userPrompt);
  }

  const text = response.text || '{"title":"","content":""}';
  // Extract JSON from response (handle potential markdown code blocks)
  const jsonMatch = text.match(/\{[\s\S]*"title"[\s\S]*"content"[\s\S]*\}/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[0]);
  }
  return JSON.parse(text);
}

export interface PostPerformanceData {
  publishedAt: string;
  viewsCount: number;
  likesCount: number;
  repliesCount: number;
}

export interface DashboardInsightResult {
  insightText: string;
  actionText?: string;
  actionTime?: string;
}

export async function generateDashboardInsight(
  posts: PostPerformanceData[],
): Promise<DashboardInsightResult> {
  if (posts.length < 5) {
    return {
      insightText:
        "No insights available yet. Keep posting to gain more insights about your optimal posting times and content performance.",
    };
  }

  const postsData = posts.map((p) => ({
    day: new Date(p.publishedAt).toLocaleDateString("en-US", {
      weekday: "long",
    }),
    hour: new Date(p.publishedAt).getHours(),
    views: p.viewsCount,
    likes: p.likesCount,
    replies: p.repliesCount,
    engagement:
      p.viewsCount > 0
        ? ((p.likesCount + p.repliesCount) / p.viewsCount) * 100
        : 0,
  }));

  const systemPrompt = `You are an AI growth coach analyzing X (Twitter) post performance. 
Look at the data and share ONE genuinely useful observation - something the user might not have noticed.
Be conversational and specific. Use actual numbers from the data when relevant.
Keep it to 1-2 sentences max. No generic advice.`;

  const userPrompt = `Post performance data:
${JSON.stringify(postsData, null, 2)}

Share one specific insight based on patterns you see. Just the insight text, nothing else.`;

  try {
    const response = await callGemini(FALLBACK_MODEL, systemPrompt, userPrompt);
    const text = (response.text || "").trim();

    // Return plain text response as insight
    if (text) {
      return { insightText: text };
    }

    return {
      insightText:
        "Keep posting consistently to gather more data for personalized insights.",
    };
  } catch (error) {
    console.error("[gemini] Failed to generate dashboard insight:", error);
    return {
      insightText:
        "Unable to generate insights at this time. Keep posting to build your performance history.",
    };
  }
}

export async function generateImageWithGemini(
  prompt: string,
  postContent?: string,
): Promise<string> {
  const imagePrompt = postContent
    ? `Create an engaging social media image for this post: "${postContent}". Style: ${
        prompt || "Modern, clean, professional"
      }`
    : prompt;

  const interaction = await ai.interactions.create({
    model: "gemini-3-pro-image-preview",
    input: imagePrompt,
    response_modalities: ["image"],
  });

  for (const output of interaction.outputs || []) {
    if (output.type === "image" && output.data) {
      return `data:${output.mime_type || "image/png"};base64,${output.data}`;
    }
  }

  return "";
}
