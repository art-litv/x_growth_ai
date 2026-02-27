import { createClient } from "@/lib/supabase/server";
import { generateText, generateObject } from "ai";
import { z } from "zod";
import { primaryModel, fastModel } from "@/lib/ai/models";
import { callXAIWithTools, liveSearchTool } from "@/lib/ai/xai-tools";
import { generateImageWithGemini } from "@/lib/gemini/client";
import { TwitterApi } from "twitter-api-v2";

interface BenchmarkResult {
  type: "result" | "error" | "started" | "completed";
  workflow?: string;
  label?: string;
  status?: "success" | "error";
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  durationMs?: number;
  api?: string;
  model?: string;
  error?: string;
  imageCount?: number;
  total?: number;
  current?: number;
}

const WORKFLOWS = [
  { id: "generate_post", label: "Generate Post", api: "xai", model: "grok-4-1-fast-reasoning" },
  { id: "reply_suggestions", label: "Reply Suggestions", api: "xai", model: "grok-4-1-fast-reasoning" },
  { id: "ai_edit", label: "AI Edit Post", api: "xai", model: "grok-4-1-fast-reasoning" },
  { id: "generate_image", label: "Generate Image", api: "gemini", model: "gemini-3-pro-image-preview" },
  { id: "post_analysis", label: "Post Analysis", api: "xai+twitterapi.io", model: "grok-4-1-fast-reasoning" },
  { id: "dashboard_insight", label: "Dashboard Insight", api: "xai", model: "grok-4-1-fast-reasoning" },
  { id: "fetch_author_timeline", label: "Fetch Author Timeline", api: "twitterapi.io", model: "n/a" },
  { id: "reply_to_reply", label: "Reply-to-Reply Suggestions", api: "xai", model: "grok-4-1-fast-reasoning" },
  // Official X API v2 reads (pay-per-use)
  { id: "x_v2_tweet_search", label: "Tweet Search (v2)", api: "x-api-v2", model: "n/a" },
  { id: "x_v2_user_lookup", label: "User Lookup (v2)", api: "x-api-v2", model: "n/a" },
  { id: "x_v2_list_tweets", label: "List Tweets (v2)", api: "x-api-v2", model: "n/a" },
];

async function runGeneratePost(): Promise<Partial<BenchmarkResult>> {
  const { content, usage } = await callXAIWithTools({
    model: "grok-4-1-fast-reasoning",
    system: "You are a social media expert. Write engaging X/Twitter posts.",
    prompt: `Search X for what's currently trending around AI and technology.\n\nNow write 1 original X post that could realistically go viral.\n\nRespond with ONLY a JSON object: { "title": "3-5 word summary", "content": "the post" }`,
    tools: liveSearchTool(),
    temperature: 0.9,
  });

  if (!content) throw new Error("No content returned");

  return {
    inputTokens: usage?.input_tokens,
    outputTokens: usage?.output_tokens,
    totalTokens: usage?.total_tokens,
  };
}

async function runReplySuggestions(): Promise<Partial<BenchmarkResult>> {
  const repliesSchema = z.object({
    replies: z.array(
      z.object({
        style: z.string(),
        reply: z.string(),
      }),
    ),
  });

  const { usage } = await generateObject({
    model: primaryModel,
    schema: repliesSchema,
    system: "You are helping generate reply suggestions for X/Twitter posts.",
    prompt: `Original post by @elonmusk:\n"The future of AI is incredibly exciting. We're just getting started."\n\nGenerate exactly 3 reply options:\n- "Agreeing": Supportive and adds value\n- "Challenging": Respectfully disagrees\n- "Curious": Asks a thoughtful question\n\nReturn valid JSON: { "replies": [{ "style": "Agreeing", "reply": "..." }, { "style": "Challenging", "reply": "..." }, { "style": "Curious", "reply": "..." }] }`,
  });

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: (usage.inputTokens || 0) + (usage.outputTokens || 0),
  };
}

async function runAiEdit(): Promise<Partial<BenchmarkResult>> {
  const { usage } = await generateText({
    model: primaryModel,
    system: `You are an expert social media content editor. Modify the given post based on the user's instruction.\n\nRules:\n- Keep under 280 characters\n- Maintain original intent\n- Return ONLY the modified content`,
    prompt: `Original post:\n"AI is changing everything. The companies that adapt fastest will win. Those that don't will be left behind."\n\nInstruction: Make it more casual and add humor\n\nReturn ONLY the modified post content:`,
  });

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: (usage.inputTokens || 0) + (usage.outputTokens || 0),
  };
}

async function runGenerateImage(): Promise<Partial<BenchmarkResult>> {
  const result = await generateImageWithGemini(
    "Modern, clean, professional",
    "AI is transforming the future of work",
  );

  if (!result) throw new Error("No image returned");

  return { imageCount: 1 };
}

async function runPostAnalysis(): Promise<Partial<BenchmarkResult>> {
  // Fetch a real tweet via twitterapi.io (unofficial)
  const twitterStart = Date.now();
  const tweetResponse = await fetch(
    `https://api.twitterapi.io/twitter/tweets?tweet_ids=1879374877498151190`,
    {
      method: "GET",
      headers: { "X-API-Key": process.env.TWITTER_API_KEY || "" },
    },
  );

  if (!tweetResponse.ok) {
    throw new Error(`twitterapi.io error: ${tweetResponse.status}`);
  }

  const tweetData = await tweetResponse.json();
  const tweet = tweetData.tweets?.[0];
  const tweetText = tweet?.text || "Sample post for analysis";
  const twitterDuration = Date.now() - twitterStart;

  const breakdownSchema = z.object({
    hook: z.object({ text: z.string(), analysis: z.string() }),
    value: z.object({ text: z.string(), analysis: z.string() }),
    cta: z.object({ text: z.string(), analysis: z.string() }),
  });

  const { usage } = await generateObject({
    model: primaryModel,
    schema: breakdownSchema,
    system: "You are an expert content analyst. Break down posts into Hook, Value, and CTA.",
    prompt: `Analyze this post and break it down:\n\n"${tweetText}"`,
  });

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: (usage.inputTokens || 0) + (usage.outputTokens || 0),
    durationMs: twitterDuration,
  };
}

async function runDashboardInsight(): Promise<Partial<BenchmarkResult>> {
  const samplePosts = [
    { day: "Monday", hour: 9, views: 1200, likes: 45, replies: 8, engagement: 4.4 },
    { day: "Tuesday", hour: 14, views: 3400, likes: 120, replies: 23, engagement: 4.2 },
    { day: "Wednesday", hour: 11, views: 800, likes: 30, replies: 5, engagement: 4.4 },
    { day: "Thursday", hour: 16, views: 5600, likes: 230, replies: 45, engagement: 4.9 },
    { day: "Friday", hour: 10, views: 2100, likes: 78, replies: 12, engagement: 4.3 },
    { day: "Monday", hour: 8, views: 1500, likes: 55, replies: 10, engagement: 4.3 },
  ];

  const { usage } = await generateText({
    model: fastModel,
    system: "You are an AI growth coach analyzing X post performance. Share ONE useful observation. 1-2 sentences max.",
    prompt: `Post performance data:\n${JSON.stringify(samplePosts, null, 2)}\n\nShare one specific insight.`,
  });

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: (usage.inputTokens || 0) + (usage.outputTokens || 0),
  };
}

async function runFetchAuthorTimeline(): Promise<Partial<BenchmarkResult>> {
  const apiKey = process.env.TWITTER_API_KEY;
  if (!apiKey) throw new Error("TWITTER_API_KEY not set");

  const response = await fetch(
    `https://api.twitterapi.io/twitter/user/last_tweets?userName=elonmusk`,
    {
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
    },
  );

  if (!response.ok) {
    throw new Error(`twitterapi.io error: ${response.status}`);
  }

  await response.json();

  // twitterapi.io - no AI tokens, just API cost
  return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
}

async function runReplyToReply(): Promise<Partial<BenchmarkResult>> {
  const repliesSchema = z.object({
    replies: z.array(z.string()).max(3),
  });

  const { usage } = await generateObject({
    model: primaryModel,
    schema: repliesSchema,
    system: "You are helping a Twitter/X user respond to a reply on their post. Generate 3 different reply options that are friendly, concise, and varied in tone.",
    prompt: `Original post: "AI will replace 80% of jobs in the next decade"\n\nReply from @techguy: "This is way too optimistic. Most jobs require human judgment that AI can't replicate."\n\nGenerate exactly 3 reply suggestions.`,
  });

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: (usage.inputTokens || 0) + (usage.outputTokens || 0),
  };
}

// --- Official X API v2 benchmarks (read-only, uses bearer token) ---

async function runXV2TweetSearch(): Promise<Partial<BenchmarkResult>> {
  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) throw new Error("TWITTER_BEARER_TOKEN not set");

  const client = new TwitterApi(bearerToken);
  const result = await client.v2.search("AI min_faves:100", {
    max_results: 10,
    "tweet.fields": ["created_at", "public_metrics", "author_id"],
    "user.fields": ["profile_image_url", "description", "public_metrics"],
    expansions: ["author_id"],
  });

  const count = result.data?.data?.length || 0;
  if (count === 0) throw new Error("No tweets returned from v2 search");

  // Official X API: fixed cost per call, no tokens
  return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
}

async function runXV2UserLookup(): Promise<Partial<BenchmarkResult>> {
  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) throw new Error("TWITTER_BEARER_TOKEN not set");

  const client = new TwitterApi(bearerToken);
  const user = await client.v2.userByUsername("elonmusk", {
    "user.fields": ["public_metrics", "description", "profile_image_url"],
  });

  if (!user.data) throw new Error("No user returned from v2 lookup");

  return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
}

async function runXV2ListTweets(): Promise<Partial<BenchmarkResult>> {
  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) throw new Error("TWITTER_BEARER_TOKEN not set");

  // Use a well-known public list (Twitter's own "Official Accounts")
  // If this fails, the benchmark will show the error — admin can update the list ID
  const client = new TwitterApi(bearerToken);
  const result = await client.v2.listTweets("84839422", {
    max_results: 10,
    "tweet.fields": ["created_at", "public_metrics", "author_id"],
    "user.fields": ["profile_image_url", "public_metrics", "username"],
    expansions: ["author_id"],
  });

  const count = result.data?.data?.length || 0;
  if (count === 0) throw new Error("No tweets returned from v2 listTweets");

  return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return new Response("Forbidden", { status: 403 });
  }

  const encoder = new TextEncoder();
  let isClosed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: BenchmarkResult) => {
        if (isClosed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          isClosed = true;
        }
      };

      const closeStream = () => {
        if (isClosed) return;
        isClosed = true;
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        isClosed = true;
      });

      try {
        send({ type: "started", total: WORKFLOWS.length });

        const runners: Record<string, () => Promise<Partial<BenchmarkResult>>> = {
          generate_post: runGeneratePost,
          reply_suggestions: runReplySuggestions,
          ai_edit: runAiEdit,
          generate_image: runGenerateImage,
          post_analysis: runPostAnalysis,
          dashboard_insight: runDashboardInsight,
          fetch_author_timeline: runFetchAuthorTimeline,
          reply_to_reply: runReplyToReply,
          x_v2_tweet_search: runXV2TweetSearch,
          x_v2_user_lookup: runXV2UserLookup,
          x_v2_list_tweets: runXV2ListTweets,
        };

        for (let i = 0; i < WORKFLOWS.length; i++) {
          if (isClosed) break;

          const wf = WORKFLOWS[i];
          const startTime = Date.now();

          try {
            const result = await runners[wf.id]();
            const durationMs = Date.now() - startTime;

            send({
              type: "result",
              workflow: wf.id,
              label: wf.label,
              status: "success",
              inputTokens: result.inputTokens ?? 0,
              outputTokens: result.outputTokens ?? 0,
              totalTokens: result.totalTokens ?? 0,
              durationMs: result.durationMs ? durationMs + result.durationMs : durationMs,
              api: wf.api,
              model: wf.model,
              imageCount: result.imageCount,
              current: i + 1,
              total: WORKFLOWS.length,
            });
          } catch (error) {
            send({
              type: "result",
              workflow: wf.id,
              label: wf.label,
              status: "error",
              error: error instanceof Error ? error.message : "Unknown error",
              durationMs: Date.now() - startTime,
              api: wf.api,
              model: wf.model,
              current: i + 1,
              total: WORKFLOWS.length,
            });
          }
        }

        send({ type: "completed" });
        closeStream();
      } catch (error) {
        send({
          type: "error",
          error: error instanceof Error ? error.message : "Benchmark failed",
        });
        closeStream();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
