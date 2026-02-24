/**
 * Server-safe topic data (no JSX/React dependencies).
 * Source of truth for topic IDs, names, and keywords.
 * The client-side TOPICS in topics-step.tsx adds icons on top of this data.
 */

export interface TopicData {
  id: string;
  name: string;
  keywords: string[];
}

export const TOPIC_DATA: TopicData[] = [
  {
    id: "coding",
    name: "Coding",
    keywords: [
      "javascript", "python", "react", "dev", "programming", "developer",
      "coding", "webdev", "frontend", "backend", "fullstack", "software",
      "engineer", "typescript", "nodejs",
    ],
  },
  {
    id: "marketing",
    name: "Marketing",
    keywords: [
      "marketing", "seo", "socialmedia", "digitalmarketing", "contentmarketing",
      "growthmarketing", "advertising", "brand", "promotion", "leads",
    ],
  },
  {
    id: "startups",
    name: "Startups",
    keywords: [
      "startup", "founder", "entrepreneur", "venture", "funding", "pitch",
      "mvp", "innovation", "techstartup", "unicorn", "angel", "vc",
    ],
  },
  {
    id: "ai",
    name: "AI & Machine Learning",
    keywords: [
      "ai", "machinelearning", "llm", "chatgpt", "openai",
      "artificialintelligence", "automation", "nlp", "neural",
      "deep learning", "gpt", "claude",
    ],
  },
  {
    id: "design",
    name: "Design & UX",
    keywords: [
      "design", "ui", "ux", "productdesign", "graphic", "creative", "figma",
      "interface", "userexperience", "webdesign", "visual",
    ],
  },
  {
    id: "finance",
    name: "Finance",
    keywords: [
      "finance", "investing", "trading", "fintech", "stockmarket", "stocks",
      "wallstreet", "portfolio", "wealth", "personalfinance",
    ],
  },
  {
    id: "crypto",
    name: "Crypto",
    keywords: [
      "crypto", "bitcoin", "ethereum", "defi", "nft", "blockchain", "web3",
      "solana", "altcoin", "cryptocurrency",
    ],
  },
  {
    id: "gambling",
    name: "Gambling",
    keywords: [
      "gambling", "betting", "sportsbet", "poker", "casino", "wager", "odds",
      "parlay", "blackjack", "slots",
    ],
  },
  {
    id: "content",
    name: "Content Creation",
    keywords: [
      "contentcreator", "youtube", "podcast", "writing", "blogging", "creator",
      "influencer", "socialmedia", "vlog", "streaming",
    ],
  },
  {
    id: "saas",
    name: "SaaS & Product",
    keywords: [
      "saas", "product", "productmanagement", "b2b", "productled",
      "subscription", "software", "api", "microsaas",
    ],
  },
  {
    id: "personal-brand",
    name: "Personal Branding",
    keywords: [
      "personalbrand", "thoughtleader", "influencer", "personaldevelopment",
      "selfimprovement", "career", "networking",
    ],
  },
  {
    id: "freelancing",
    name: "Freelancing",
    keywords: [
      "freelance", "consultant", "solopreneur", "remote work", "gig", "upwork",
      "fiverr", "independent", "contractor",
    ],
  },
  {
    id: "tech-news",
    name: "Tech News",
    keywords: [
      "technews", "tech", "technology", "innovation", "gadgets", "bigtech",
      "siliconvalley", "techindustry",
    ],
  },
  {
    id: "growth",
    name: "Growth Hacking",
    keywords: [
      "growth", "growthhacking", "acquisition", "retention", "conversion",
      "growthmarketing", "experiments", "metrics",
    ],
  },
  {
    id: "sports",
    name: "Sports",
    keywords: [
      "sports", "football", "basketball", "soccer", "nba", "nfl", "athletics",
      "esports", "fitness", "training", "mma", "tennis",
    ],
  },
];

/** Map of topic ID → TopicData for quick lookup */
export const TOPIC_MAP = new Map(TOPIC_DATA.map((t) => [t.id, t]));
