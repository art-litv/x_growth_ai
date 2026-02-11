import { GoogleGenAI } from "@google/genai";
import { generateObject, generateText } from "ai";
import { z } from "zod";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import {
  postGenerationModel,
  fallbackModel,
  fastModel,
  primaryModel,
} from "@/lib/ai/models";

// Native Google SDK — kept for file uploads & image generation only
const googleAi = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_API_KEY || "",
});

export interface DocumentFile {
  buffer: ArrayBuffer;
  mimeType: string;
  fileName: string;
}

export async function uploadFileToGemini(
  doc: DocumentFile,
): Promise<{ uri: string; mimeType: string } | null> {
  try {
    console.log(
      `[file-upload] Uploading file: ${doc.fileName}, type: ${doc.mimeType}, size: ${doc.buffer.byteLength} bytes`,
    );
    const blob = new Blob([doc.buffer], { type: doc.mimeType });
    const file = await googleAi.files.upload({
      file: blob,
      config: { displayName: doc.fileName },
    });
    console.log(
      `[file-upload] File uploaded, name: ${file.name}, state: ${file.state}`,
    );

    // Wait for processing
    let getFile = await googleAi.files.get({ name: file.name! });
    let attempts = 0;
    while (getFile.state === "PROCESSING" && attempts < 10) {
      console.log(
        `[file-upload] File still processing... attempt ${attempts + 1}`,
      );
      await new Promise((resolve) => setTimeout(resolve, 1000));
      getFile = await googleAi.files.get({ name: file.name! });
      attempts++;
    }

    if (getFile.state === "FAILED") {
      console.error(`[file-upload] File processing failed: ${doc.fileName}`);
      return null;
    }

    console.log(`[file-upload] File ready, URI: ${getFile.uri}`);
    return { uri: getFile.uri!, mimeType: getFile.mimeType! };
  } catch (error) {
    console.error(
      `[file-upload] Failed to upload file ${doc.fileName}:`,
      error,
    );
    return null;
  }
}

export async function generateSinglePostWithGemini(
  customPrompt: string,
  examplePosts: string[],
  tags: string[],
  previousPosts: string[] = [],
  characterLimit: number = 280,
  documentFiles: { uri: string; mimeType: string }[] = [],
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

  const documentContext =
    documentFiles.length > 0
      ? `\n\n📄 CRITICAL - READ THE ATTACHED DOCUMENTS: You have been provided with ${documentFiles.length} document(s) attached to this request. You MUST read and analyze these documents carefully and follow ANY instructions, rules, or guidance contained within them. The documents take precedence over other instructions. Apply what you learn from the documents to the post you generate.`
      : "";

  const systemPrompt = `${customPrompt}${documentContext}\n\nBest practices for X posts:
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

  // Use Vercel AI SDK with structured output (Grok)
  try {
    console.log(`[ai] running ${postGenerationModel.modelId} via AI SDK`);
    const { object } = await generateObject({
      model: postGenerationModel,
      schema: z.object({
        title: z.string().describe("Short 3-5 word title summarizing the post"),
        content: z.string().describe("The full post content"),
      }),
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object;
  } catch (error: unknown) {
    console.warn(
      `[ai] Primary model failed, falling back:`,
      (error as Error).message,
    );
    const { object } = await generateObject({
      model: fallbackModel,
      schema: z.object({
        title: z.string(),
        content: z.string(),
      }),
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object;
  }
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
    console.log(`[ai] running ${fastModel.modelId} for dashboard insight`);
    const { text } = await generateText({
      model: fastModel,
      system: systemPrompt,
      prompt: userPrompt,
    });

    if (text.trim()) {
      return { insightText: text.trim() };
    }

    return {
      insightText:
        "Keep posting consistently to gather more data for personalized insights.",
    };
  } catch (error) {
    console.error("[ai] Failed to generate dashboard insight:", error);
    return {
      insightText:
        "Unable to generate insights at this time. Keep posting to build your performance history.",
    };
  }
}

export async function generateReplySuggestions(
  customPrompt: string,
  postContent: string,
  authorUsername: string,
  count: number,
  imageUrls?: string[],
): Promise<string[]> {
  const systemPrompt = `${customPrompt}\n\nBest practices for X replies:
- Be relevant to the original post
- Add value or a new perspective
- Be concise and engaging
- Encourage further conversation
- Be authentic and genuine`;

  const imageContext = imageUrls?.length
    ? " Consider the attached image(s) in your response."
    : "";

  const userPrompt = `Original post by @${authorUsername}:\n"${postContent}"\n\nGenerate ${count} different reply options. Make each reply distinct in approach (e.g., one thoughtful, one with a question, one with added insight).${imageContext}\n\nReturn ONLY valid JSON in this exact format: { "replies": ["...", "...", "..."] }`;

  const repliesSchema = z.object({
    replies: z.array(z.string()).describe("Array of reply suggestions"),
  });

  try {
    console.log(`[ai] running ${primaryModel.modelId} for reply suggestions`);
    const { object } = await generateObject({
      model: primaryModel,
      schema: repliesSchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object.replies || [];
  } catch (error: unknown) {
    console.warn(
      `[ai] Primary failed for replies, falling back:`,
      (error as Error).message,
    );
    try {
      const { object } = await generateObject({
        model: fallbackModel,
        schema: repliesSchema,
        system: systemPrompt,
        prompt: userPrompt,
      });
      return object.replies || [];
    } catch (fbError) {
      console.error("[ai] Failed to generate reply suggestions:", fbError);
      return [];
    }
  }
}

export async function generateReplyToReplySuggestions(
  replyContent: string,
  originalPostContent: string | undefined,
  authorUsername: string,
): Promise<string[]> {
  const systemPrompt = `You are helping a Twitter/X user respond to a reply on their post. Generate 3 different reply options that are:
- Friendly and engaging
- Concise (under 280 characters each)
- Appropriate for Twitter/X
- Varied in tone (one grateful, one informative, one conversational)`;

  const userPrompt = `Original post: "${originalPostContent || "Not provided"}"

Reply from @${authorUsername}: "${replyContent}"

Generate exactly 3 reply suggestions.`;

  const repliesSchema = z.object({
    replies: z.array(z.string()).max(3),
  });

  try {
    console.log(`[ai] running ${primaryModel.modelId} for reply-to-reply`);
    const { object } = await generateObject({
      model: primaryModel,
      schema: repliesSchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    return (object.replies || []).slice(0, 3).map((s) => s.trim());
  } catch (error: unknown) {
    console.warn(
      `[ai] Primary failed for reply-to-reply, falling back:`,
      (error as Error).message,
    );
    try {
      const { object } = await generateObject({
        model: fallbackModel,
        schema: repliesSchema,
        system: systemPrompt,
        prompt: userPrompt,
      });
      return (object.replies || []).slice(0, 3).map((s) => s.trim());
    } catch (fbError) {
      console.error(
        "[ai] Failed to generate reply-to-reply suggestions:",
        fbError,
      );
      return [];
    }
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

  // Image generation stays on Google — no Grok equivalent via AI SDK
  const interaction = await googleAi.interactions.create({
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
