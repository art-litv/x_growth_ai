import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY || "" });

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

async function analyzePostWithGemini(content: string) {
  const systemPrompt = `You are an expert content analyst specializing in viral social media posts. 
Your job is to break down posts into their core components: Hook, Value, and CTA (Call to Action).

Analyze the given post and identify:
1. THE HOOK - The opening line(s) that grab attention. This is usually contrarian, surprising, or creates curiosity.
2. THE VALUE - The main content that provides insight, teaches something, or delivers on the hook's promise.
3. THE CTA - The call to action, engagement prompt, or closing statement that encourages interaction.

For each component, provide:
- The exact text from the post (or "N/A" if not present)
- A brief analysis explaining why it works

Return ONLY valid JSON in this exact format:
{
  "hook": {
    "text": "exact text from post",
    "analysis": "why this hook works"
  },
  "value": {
    "text": "exact text from post", 
    "analysis": "why this value section works"
  },
  "cta": {
    "text": "exact text from post",
    "analysis": "why this CTA works"
  }
}`;

  const userPrompt = `Analyze this viral post and break it down into Hook, Value, and CTA:

"${content}"`;

  let response;
  try {
    response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
      },
    });
  } catch {
    console.log(
      "[post-analyzer] gemini-3-pro-preview failed, falling back to gemini-2.0-flash",
    );
    response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
      },
    });
  }

  const text = response.text || "{}";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[0]);
  }
  return JSON.parse(text);
}

export async function POST(request: Request) {
  try {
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
    const tweetData = await fetchTweetFromApi(tweetId);

    // Analyze with Gemini
    const breakdown = await analyzePostWithGemini(tweetData.text);

    return NextResponse.json({
      author: {
        name: tweetData.author.name,
        username: tweetData.author.userName,
        avatarUrl: tweetData.author.profilePicture,
      },
      content: tweetData.text,
      metrics: {
        likes: tweetData.likeCount,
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
