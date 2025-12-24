import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateKeywordSuggestions(
  profileDescription: string
): Promise<string[]> {
  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `You are an expert at X (Twitter) growth and audience targeting. Based on a user's profile description, suggest relevant keywords/hashtags they should follow and engage with to grow their audience. Return only a JSON array of 10-15 lowercase keywords without hashtags.`,
      },
      {
        role: "user",
        content: `Profile description: "${profileDescription}"\n\nGenerate relevant keywords for X/Twitter growth.`,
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
  tags: string[]
): Promise<{ title: string; content: string }[]> {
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
            "\n\n"
          )}\n\nGenerate ${count} unique, engaging X posts. For each post, also generate a short title (3-5 words) that summarizes the post's main idea.\n\nReturn as JSON: { "posts": [{ "title": "...", "content": "..." }] }`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || '{"posts":[]}';
  const parsed = JSON.parse(content);
  return parsed.posts || [];
}

export async function generateReplySuggestions(
  customPrompt: string,
  postContent: string,
  authorUsername: string,
  count: number,
  imageUrls?: string[]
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
