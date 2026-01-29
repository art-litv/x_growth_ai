import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateKeywordSuggestions(
  communities: { name: string; description?: string }[],
): Promise<string[]> {
  const communityContext = communities
    .map((c) => `- ${c.name}${c.description ? `: ${c.description}` : ""}`)
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `You are an expert at X (Twitter) growth and audience targeting. Based on the communities a user is interested in, suggest relevant keywords/hashtags they should follow and engage with to grow their audience. Return a JSON object with a "keywords" array of 10-15 lowercase keywords without hashtags.`,
      },
      {
        role: "user",
        content: `Communities the user is interested in:\n${communityContext}\n\nGenerate relevant keywords for X/Twitter growth based on these communities.`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || '{"keywords":[]}';
  const parsed = JSON.parse(content);
  return parsed.keywords || [];
}

export async function generatePosts(
  customPrompt: string,
  examplePosts: string[],
  count: number,
  tags: string[],
  previousPosts: string[] = [],
): Promise<{ title: string; content: string }[]> {
  const previousContext =
    previousPosts.length > 0
      ? `\n\n⚠️ CRITICAL - FORBIDDEN TOPICS ⚠️
The following posts have ALREADY been published. You MUST NOT create posts about the same topics, concepts, tips, techniques, or ideas - even if worded differently:

${previousPosts.map((p, i) => `${i + 1}. "${p}"`).join("\n\n")}

RULES:
- If a previous post discusses a specific programming concept (e.g., nullish coalescing, destructuring, async/await), you CANNOT write about that concept again
- If a previous post gives a specific tip, you CANNOT give a similar tip
- Each new post MUST be about a COMPLETELY DIFFERENT subject matter
- Semantic similarity is NOT allowed - different wording of the same idea is still a duplicate
- When in doubt, pick an entirely different topic area`
      : "";

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `${customPrompt}\n\nBest practices for X posts:
- Keep posts concise (under 280 characters)
- Use hooks to grab attention
- Add value or insights
- Encourage engagement with questions or calls to action
- Be authentic and conversational
- Use relevant keywords naturally: ${tags.join(", ")}`,
      },
      {
        role: "user",
        content: `Based on these trending/recent posts as inspiration:\n\n${examplePosts
          .map((p, i) => `${i + 1}. ${p}`)
          .join(
            "\n\n",
          )}${previousContext}\n\nGenerate ${count} unique, engaging X posts. For each post, also generate a short title (3-5 words) that summarizes the post's main idea.\n\nReturn as JSON: { "posts": [{ "title": "...", "content": "..." }] }`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || '{"posts":[]}';
  const parsed = JSON.parse(content);
  return parsed.posts || [];
}

export async function generateSinglePost(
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
      ? `- You can write longer posts (up to ${characterLimit.toLocaleString()} characters) - take advantage of this for detailed insights`
      : `- Keep posts concise (under ${characterLimit} characters)`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `${customPrompt}\n\nBest practices for X posts:
${lengthGuidance}
- Use hooks to grab attention
- Add value or insights
- Encourage engagement with questions or calls to action
- Be authentic and conversational
- Use relevant keywords naturally: ${tags.join(", ")}`,
      },
      {
        role: "user",
        content: `Based on these trending/recent posts as inspiration:\n\n${examplePosts
          .map((p, i) => `${i + 1}. ${p}`)
          .join(
            "\n\n",
          )}${previousContext}\n\nGenerate 1 unique, engaging X post. Also generate a short title (3-5 words) that summarizes the post's main idea.\n\nReturn as JSON: { "title": "...", "content": "..." }`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content =
    response.choices[0]?.message?.content || '{"title":"","content":""}';
  return JSON.parse(content);
}

export async function generateReplySuggestions(
  customPrompt: string,
  postContent: string,
  authorUsername: string,
  count: number,
  imageUrls?: string[],
): Promise<string[]> {
  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `Original post by @${authorUsername}:\n"${postContent}"\n\nGenerate ${count} different reply options. Make each reply distinct in approach (e.g., one thoughtful, one with a question, one with added insight).${
        imageUrls?.length
          ? " Consider the attached image(s) in your response."
          : ""
      }\n\nReturn as JSON: { "replies": ["...", "...", "..."] }`,
    },
  ];

  if (imageUrls?.length) {
    for (const url of imageUrls) {
      userContent.push({
        type: "image_url",
        image_url: { url },
      });
    }
  }

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `${customPrompt}\n\nBest practices for X replies:
- Be relevant to the original post
- Add value or a new perspective
- Be concise and engaging
- Encourage further conversation
- Be authentic and genuine`,
      },
      {
        role: "user",
        content: userContent,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || '{"replies":[]}';
  const parsed = JSON.parse(content);
  return parsed.replies || [];
}

export async function generateImage(
  prompt: string,
  postContent?: string,
): Promise<string> {
  const imagePrompt = postContent
    ? `Create an engaging social media image for this post: "${postContent}". Style: ${
        prompt || "Modern, clean, professional"
      }`
    : prompt;

  const response = await openai.images.generate({
    model: "gpt-image-1.5",
    prompt: imagePrompt,
    n: 1,
    size: "1024x1024",
    quality: "high",
  });

  return response.data?.[0]?.url || "";
}
