export interface ReplyStyle {
  id: string;
  name: string;
  icon: string;
  prompt: string;
}

export const REPLY_STYLE_COLORS: Record<string, string> = {
  Agreeing: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400",
  Challenging:
    "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400",
  Curious: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400",
};

export const REPLY_STYLES: ReplyStyle[] = [
  {
    id: "agreeing",
    name: "Agreeing",
    icon: "👍",
    prompt:
      "Write a supportive reply that builds on the author's point. Add value by expanding on their idea or sharing a complementary perspective. Be genuine and enthusiastic without being over-the-top.",
  },
  {
    id: "challenging",
    name: "Challenging",
    icon: "🤔",
    prompt:
      "Write a reply that respectfully offers a different perspective or counterpoint. Be thought-provoking without being confrontational. Show that you've considered their view but see it differently.",
  },
  {
    id: "curious",
    name: "Curious",
    icon: "❓",
    prompt:
      "Write a reply that asks a thoughtful follow-up question to drive conversation. Show genuine interest in learning more about their perspective. The question should invite a meaningful response.",
  },
];
