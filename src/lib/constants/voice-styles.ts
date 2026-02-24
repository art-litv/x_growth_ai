export interface VoiceStyle {
  id: string;
  name: string;
  description: string;
  prompt: string;
  icon: string;
  isAuthorStyle?: boolean;
  isMyStyle?: boolean;
}

export const VOICE_STYLES: VoiceStyle[] = [
  {
    id: "my-style",
    name: "My Style",
    description: "Generate content in your own writing style",
    prompt:
      "Mimic the selected author's unique writing style, tone, vocabulary, and patterns from the example posts provided. Do NOT use any other tone - match the author exactly.",
    icon: "UserPen",
    isMyStyle: true,
  },
  {
    id: "author",
    name: "Author Style",
    description: "Copy the writing style of a specific author",
    prompt:
      "Mimic the selected author's unique writing style, tone, vocabulary, and patterns from the example posts provided. Do NOT use any other tone - match the author exactly.",
    icon: "Sparkles",
    isAuthorStyle: true,
  },
  {
    id: "professional",
    name: "Professional",
    description: "Clear, authoritative, and business-focused tone",
    prompt: `Write in a professional, authoritative tone. Use clear and concise language. Focus on delivering value and insights. Maintain credibility through well-structured arguments. Avoid slang or overly casual expressions. Sound like a respected industry expert sharing knowledge.`,
    icon: "Briefcase",
  },
  {
    id: "casual",
    name: "Casual & Friendly",
    description: "Relaxed, approachable, like talking to a friend",
    prompt: `Write in a casual, friendly tone as if chatting with a friend. Use conversational language, contractions, and relatable examples. Be warm and approachable. Include light humor where appropriate. Make complex topics feel accessible and easy to understand.`,
    icon: "Coffee",
  },
  {
    id: "witty",
    name: "Witty & Clever",
    description: "Sharp humor, clever observations, memorable takes",
    prompt: `Write with wit and cleverness. Use sharp observations, unexpected angles, and intelligent humor. Be memorable through wordplay or surprising insights. Balance being entertaining with being substantive. Aim for posts that make people think AND smile.`,
    icon: "Lightbulb",
  },
  {
    id: "inspirational",
    name: "Inspirational",
    description: "Motivating, uplifting, empowering language",
    prompt: `Write in an inspirational, motivating tone. Use empowering language that uplifts the reader. Share wisdom and encouragement. Focus on possibilities and growth. Include calls to action that inspire change. Make readers feel capable and motivated.`,
    icon: "Rocket",
  },
  {
    id: "educational",
    name: "Educational",
    description: "Teaching-focused, clear explanations, informative",
    prompt: `Write in an educational, teaching-focused tone. Break down complex concepts into digestible pieces. Use clear explanations with examples. Structure content for easy learning. Include actionable takeaways. Sound like a knowledgeable teacher who genuinely wants to help others learn.`,
    icon: "GraduationCap",
  },
  {
    id: "provocative",
    name: "Provocative & Bold",
    description: "Contrarian views, challenges conventional thinking",
    prompt: `Write with a provocative, bold tone. Challenge conventional wisdom and common assumptions. Present contrarian viewpoints backed by logic. Be confident and direct. Spark debate and engagement. Don't be afraid to disagree with popular opinions if you have a strong argument.`,
    icon: "Flame",
  },
  {
    id: "storytelling",
    name: "Storytelling",
    description: "Narrative-driven, personal anecdotes, engaging stories",
    prompt: `Write in a storytelling style. Use narrative techniques to engage readers. Include personal anecdotes, scenarios, or mini-stories. Create emotional connections through relatable experiences. Use descriptive language that paints pictures. Make your points through compelling narratives.`,
    icon: "BookOpen",
  },
  {
    id: "minimalist",
    name: "Minimalist",
    description: "Concise, punchy, every word counts",
    prompt: `Write in a minimalist style where every word earns its place. Be extremely concise and punchy. Use short sentences for impact. Remove all fluff and filler words. Deliver maximum value in minimum words. Think tweet poetry - dense with meaning.`,
    icon: "Minus",
  },
];

export const DEFAULT_VOICE_STYLE =
  VOICE_STYLES.find((s) => s.id === "professional") || VOICE_STYLES[1];

export const DEFAULT_POST_PROMPT = `You write viral X (Twitter) posts.
- Write like a real human, do not overuse emojis or dots
- Make blank lines between separate logical parts
- No hashtags unless asked
- Be opinionated, specific, and conversational`;
