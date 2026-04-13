import { NextResponse } from "next/server";
import { generateObject } from "ai";
import { z } from "zod";
import { primaryModel, fallbackModel } from "@/lib/ai/models";
import { createClient } from "@/lib/supabase/server";
import { checkFeatureAllowed } from "@/lib/plans/limits";
import {
  getMockSearchTweets,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

interface TweetData {
  author: {
    name: string;
    userName: string;
    profilePicture?: string;
  };
  text: string;
  likeCount: number;
  retweetCount: number;
  viewCount: number;
}

async function fetchTweetFromApi(tweetId: string): Promise<TweetData> {
  console.log("[post-analyzer] Fetching tweet:", tweetId);
  console.log(
    "[post-analyzer] API Key present:",
    !!process.env.TWITTER_API_KEY,
  );

  const response = await fetch(
    `https://api.twitterapi.io/twitter/tweets?tweet_ids=${tweetId}`,
    {
      method: "GET",
      headers: {
        "X-API-Key": process.env.TWITTER_API_KEY || "",
      },
    },
  );

  console.log("[post-analyzer] Response status:", response.status);

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[post-analyzer] API error response:", errorText);
    throw new Error(`Failed to fetch tweet: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  console.log("[post-analyzer] API response:", JSON.stringify(data, null, 2));

  // API returns { status, tweets: [...] }
  const tweet = data.tweets?.[0];
  if (!tweet) {
    throw new Error("Tweet not found in response");
  }

  return {
    author: {
      name: tweet.author?.name || "Unknown",
      userName: tweet.author?.userName || "unknown",
      profilePicture: tweet.author?.profilePicture,
    },
    text: tweet.text || "",
    likeCount: tweet.likeCount || 0,
    retweetCount: tweet.retweetCount || 0,
    viewCount: tweet.viewCount || 0,
  };
}

const breakdownSchema = z.object({
  hook: z.object({
    text: z
      .string()
      .describe("Exact text from the post that forms the hook, or 'N/A'"),
    analysis: z.string().describe("Brief analysis of why this hook works"),
  }),
  value: z.object({
    text: z
      .string()
      .describe("Exact text from the post that delivers value, or 'N/A'"),
    analysis: z
      .string()
      .describe("Brief analysis of why this value section works"),
  }),
  cta: z.object({
    text: z
      .string()
      .describe("Exact text from the post that is the CTA, or 'N/A'"),
    analysis: z.string().describe("Brief analysis of why this CTA works"),
  }),
});

async function analyzePost(content: string) {
  const systemPrompt = `You are an expert content analyst specializing in viral social media posts. 
Your job is to break down posts into their core components: Hook, Value, and CTA (Call to Action).

Analyze the given post and identify:
1. THE HOOK - The opening line(s) that grab attention. This is usually contrarian, surprising, or creates curiosity.
2. THE VALUE - The main content that provides insight, teaches something, or delivers on the hook's promise.
3. THE CTA - The call to action, engagement prompt, or closing statement that encourages interaction.

For each component, provide:
- The exact text from the post (or "N/A" if not present)
- A brief analysis explaining why it works`;

  const userPrompt = `Analyze this viral post and break it down into Hook, Value, and CTA:

"${content}"`;

  try {
    console.log(`[post-analyzer] running ${primaryModel.modelId}`);
    const { object } = await generateObject({
      model: primaryModel,
      schema: breakdownSchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object;
  } catch (error: unknown) {
    console.warn(
      `[post-analyzer] Primary failed, falling back:`,
      (error as Error).message,
    );
    const { object } = await generateObject({
      model: fallbackModel,
      schema: breakdownSchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    return object;
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allowed = await checkFeatureAllowed(
      supabase,
      user.id,
      "allowAiInsights",
    );

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Post Analyzer is not available on your current plan. Upgrade to Pro to unlock this feature.",
        },
        { status: 403 },
      );
    }

    const { url } = await request.json();

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    const tweetIdMatch = url.match(/status\/(\d+)/);
    if (!tweetIdMatch) {
      return NextResponse.json({ error: "Invalid X.com URL" }, { status: 400 });
    }

    const tweetId = tweetIdMatch[1];

    // Fetch tweet data
    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    const tweetData = testUserContext
      ? (() => {
          const mockTweet = getMockSearchTweets(`analyze-${tweetId}`, 1)[0];
          return {
            author: {
              name: mockTweet.author.name,
              userName: mockTweet.author.userName,
              profilePicture: mockTweet.author.profilePicture,
            },
            text: mockTweet.text,
            likeCount: mockTweet.likeCount,
            retweetCount: mockTweet.retweetCount,
            viewCount: mockTweet.viewCount,
          };
        })()
      : await fetchTweetFromApi(tweetId);

    // Analyze post
    const breakdown = await analyzePost(tweetData.text);

    return NextResponse.json({
      author: {
        name: tweetData.author.name,
        username: tweetData.author.userName,
        avatarUrl: tweetData.author.profilePicture,
      },
      content: tweetData.text,
      metrics: {
        retweets: tweetData.retweetCount,
        views: tweetData.viewCount,
      },
      breakdown: {
        hook: {
          text: breakdown.hook?.text || "",
          analysis: breakdown.hook?.analysis || "No hook identified",
        },
        value: {
          text: breakdown.value?.text || "",
          analysis: breakdown.value?.analysis || "No value section identified",
        },
        cta: {
          text: breakdown.cta?.text || "",
          analysis: breakdown.cta?.analysis || "No CTA identified",
        },
      },
    });
  } catch (error) {
    console.error("[post-analyzer] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to analyze post",
      },
      { status: 500 },
    );
  }
}
