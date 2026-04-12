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
import { sanitizeGeneratedPost } from "@/lib/ai/post-format";
import { callXAIWithTools, liveSearchTool } from "@/lib/ai/xai-tools";

// Native Google SDK — kept for file uploads & image generation only
const googleAi = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_API_KEY || "",
});

export interface RawDocument {
  buffer: ArrayBuffer;
  fileName: string;
  mimeType: string;
}

export async function uploadFileToGemini(
  doc: RawDocument,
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
  settingsPrompt: string,
  examplePosts: string[],
  tags: string[],
  previousPosts: string[] = [],
  characterLimit: number = 280,
  _documentFiles: { uri: string; mimeType: string }[] = [],
  postDescription: string = "",
  voiceStylePrompt: string = "",
  xaiFileIds: string[] = [],
): Promise<{ title: string; content: string }> {
  void _documentFiles;

  const previousContext =
    previousPosts.length > 0
      ? `\nAvoid repeating these already-published topics:\n${previousPosts
          .slice(0, 10)
          .map((p, i) => `${i + 1}. "${p}"`)
          .join("\n")}`
      : "";

  const lengthNote =
    characterLimit > 280
      ? `You can write up to ${characterLimit.toLocaleString()} characters.`
      : `Keep it under ${characterLimit} characters.`;

  const systemPrompt = `${settingsPrompt}\n\n${voiceStylePrompt ? `Tone of voice: ${voiceStylePrompt}\n\n` : ""}
  - Write like a real human, do not overuse emojis or dots, still put some emotions
  - Make blank lines between separate logical parts
  - No hashtags unless asked
  - Do not use dots at the end of lines
  - CRITICAL: Never use em dashes, en dashes, minus signs, or other unicode dash characters
  - Use only the plain ASCII hyphen "-" for any dash
  - Before finalizing, scan the entire output and replace every "—" or "–" with "-"
  - Do NOT start a post with 'hot take' or similarly (CRITICALLY IMPORTANT)
  \n\n${lengthNote}`;

  // User prompt: per-post description + search + generate
  const userPrompt = `${postDescription ? `Post instructions: ${postDescription}\n\n` : ""}${xaiFileIds.length > 0 ? "Use the attached documents as reference context for the post.\n\n" : ""}Search X for what's currently trending and getting engagement around these topics: ${tags.join(", ")}.

${previousContext}

Now write 1 original X post that could realistically go viral.

Final punctuation rule: output must not contain "—" or "–" anywhere. Use "-" only.

Respond with ONLY a JSON object: { "title": "3-5 word summary", "content": "the post" }`;

  console.log("[ai] voiceStylePrompt:", JSON.stringify(voiceStylePrompt));
  console.log(systemPrompt);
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
      console.error("[ai] Failed to save prompt log:", logError);
    }
  }

  // Primary: Direct xAI API with x_search for live trending context
  try {
    const { content, reasoning } = await callXAIWithTools({
      model: "grok-4-1-fast-reasoning",
      system: systemPrompt,
      prompt: userPrompt,
      tools: liveSearchTool(),
      temperature: 0.9,
      fileIds: xaiFileIds,
    });

    if (reasoning) {
      console.log(`[ai] Grok reasoning: ${reasoning.slice(0, 200)}...`);
    }

    return parsePostResponse(content);
  } catch (error: unknown) {
    console.warn(
      `[ai] xAI tools call failed, falling back to AI SDK:`,
      (error as Error).message,
    );

    // Fallback: Vercel AI SDK without tools
    try {
      const { text } = await generateText({
        model: postGenerationModel,
        system: systemPrompt,
        prompt: userPrompt,
      });
      return parsePostResponse(text);
    } catch (fbError: unknown) {
      console.warn(
        `[ai] Post generation fallback also failed:`,
        (fbError as Error).message,
      );
      const { text } = await generateText({
        model: fallbackModel,
        system: systemPrompt,
        prompt: userPrompt,
      });
      return parsePostResponse(text);
    }
  }
}

function parsePostResponse(text: string): { title: string; content: string } {
  // Try JSON parse first
  const jsonMatch = text.match(/\{[\s\S]*"title"[\s\S]*"content"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return sanitizeGeneratedPost(JSON.parse(jsonMatch[0]));
    } catch {}
  }

  // Fallback: treat the whole text as the post content
  const lines = text.trim().split("\n").filter(Boolean);
  const content = lines.join("\n").trim();
  const title = content
    .slice(0, 40)
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .trim();
  return sanitizeGeneratedPost({ title, content });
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
    replies: p.repliesCount,
    interactions: p.likesCount + p.repliesCount,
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
  imageUrls?: string[],
): Promise<{ style: string; reply: string }[]> {
  const { REPLY_STYLES } = await import("@/lib/constants/reply-styles");

  const styleInstructions = REPLY_STYLES.map(
    (s) => `- "${s.name}": ${s.prompt}`,
  ).join("\n");

  const systemPrompt = `${customPrompt}\n\nBest practices for X replies:
- Be relevant to the original post
- Add value or a new perspective
- Be concise and engaging
- Encourage further conversation
- Be authentic and genuine
- Sound human and natural - write like a real person, not a bot
- Use regular hyphens (-) instead of em dashes
- Don't overuse ellipsis (...)
- Use emojis sparingly - at most one per reply, and only when it feels natural
- Avoid generic filler phrases like "Great point!", "Love this!", "So true!"
- Don't start every reply with "This" or "I"
- Keep punctuation simple - no excessive exclamation marks
- Don't end the last sentence with a period`;

  const imageContext = imageUrls?.length
    ? " Consider the attached image(s) in your response."
    : "";

  const userPrompt = `Original post by @${authorUsername}:\n"${postContent}"\n\nGenerate exactly 3 reply options, one for each style:\n${styleInstructions}\n${imageContext}\n\nReturn ONLY valid JSON in this exact format: { "replies": [{ "style": "Agreeing", "reply": "..." }, { "style": "Challenging", "reply": "..." }, { "style": "Curious", "reply": "..." }] }`;

  const repliesSchema = z.object({
    replies: z
      .array(
        z.object({
          style: z.string().describe("The reply style name"),
          reply: z.string().describe("The reply text"),
        }),
      )
      .describe("Array of styled reply suggestions"),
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

export async function generateSingleReplySuggestion(
  customPrompt: string,
  postContent: string,
  authorUsername: string,
  styleName: string,
  imageUrls?: string[],
): Promise<string> {
  const { REPLY_STYLES } = await import("@/lib/constants/reply-styles");
  const style = REPLY_STYLES.find((s) => s.name === styleName);
  if (!style) return "";

  const systemPrompt = `${customPrompt}\n\nBest practices for X replies:
- Be relevant to the original post
- Add value or a new perspective
- Be concise and engaging
- Encourage further conversation
- Be authentic and genuine
- Sound human and natural - write like a real person, not a bot
- Use regular hyphens (-) instead of em dashes
- Don't overuse ellipsis (...)
- Use emojis sparingly - at most one per reply, and only when it feels natural
- Avoid generic filler phrases like "Great point!", "Love this!", "So true!"
- Don't start every reply with "This" or "I"
- Keep punctuation simple - no excessive exclamation marks
- Don't end the last sentence with a period`;

  const imageContext = imageUrls?.length
    ? " Consider the attached image(s) in your response."
    : "";

  const userPrompt = `Original post by @${authorUsername}:\n"${postContent}"\n\nGenerate a single reply in the "${style.name}" style: ${style.prompt}${imageContext}\n\nReturn ONLY valid JSON in this exact format: { "reply": "..." }`;

  const replySchema = z.object({
    reply: z.string().describe("The reply text"),
  });

  try {
    console.log(
      `[ai] running ${primaryModel.modelId} for single reply (${styleName})`,
    );
    const { object } = await generateObject({
      model: primaryModel,
      schema: replySchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object.reply || "";
  } catch (error: unknown) {
    console.warn(
      `[ai] Primary failed for single reply, falling back:`,
      (error as Error).message,
    );
    try {
      const { object } = await generateObject({
        model: fallbackModel,
        schema: replySchema,
        system: systemPrompt,
        prompt: userPrompt,
      });
      return object.reply || "";
    } catch (fbError) {
      console.error("[ai] Failed to generate single reply suggestion:", fbError);
      return "";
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
  const response = await googleAi.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: imagePrompt,
    config: {
      responseModalities: ["IMAGE"],
    },
  });

  const parts = response.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      return `data:${part.inlineData.mimeType || "image/png"};base64,${part.inlineData.data}`;
    }
  }

  return "";
}
