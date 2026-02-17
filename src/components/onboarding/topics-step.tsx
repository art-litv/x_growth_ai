"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  Code,
  Megaphone,
  Rocket,
  Cpu,
  Palette,
  TrendingUp,
  Video,
  Box,
  User,
  Briefcase,
  Newspaper,
  Zap,
  Trophy,
  Heart,
  Brush,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface Topic {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  keywords: string[];
}

const TOPICS: Topic[] = [
  {
    id: "coding",
    name: "Coding",
    description: "Programming, development, and software engineering",
    icon: <Code className="h-6 w-6" />,
    keywords: [
      "javascript",
      "python",
      "react",
      "dev",
      "programming",
      "developer",
      "coding",
      "webdev",
      "frontend",
      "backend",
      "fullstack",
      "software",
      "engineer",
      "typescript",
      "nodejs",
    ],
  },
  {
    id: "marketing",
    name: "Marketing",
    description: "Digital marketing, SEO, and social media growth",
    icon: <Megaphone className="h-6 w-6" />,
    keywords: [
      "marketing",
      "seo",
      "socialmedia",
      "digitalmarketing",
      "contentmarketing",
      "growthmarketing",
      "advertising",
      "brand",
      "promotion",
      "leads",
    ],
  },
  {
    id: "startups",
    name: "Startups",
    description: "Entrepreneurship, founding companies, and innovation",
    icon: <Rocket className="h-6 w-6" />,
    keywords: [
      "startup",
      "founder",
      "entrepreneur",
      "venture",
      "funding",
      "pitch",
      "mvp",
      "innovation",
      "techstartup",
      "unicorn",
      "angel",
      "vc",
    ],
  },
  {
    id: "ai",
    name: "AI & Machine Learning",
    description: "Artificial intelligence, LLMs, and automation",
    icon: <Cpu className="h-6 w-6" />,
    keywords: [
      "ai",
      "machinelearning",
      "llm",
      "chatgpt",
      "openai",
      "artificialintelligence",
      "automation",
      "nlp",
      "neural",
      "deep learning",
      "gpt",
      "claude",
    ],
  },
  {
    id: "design",
    name: "Design & UX",
    description: "UI/UX design, product design, and creativity",
    icon: <Palette className="h-6 w-6" />,
    keywords: [
      "design",
      "ui",
      "ux",
      "productdesign",
      "graphic",
      "creative",
      "figma",
      "interface",
      "userexperience",
      "webdesign",
      "visual",
    ],
  },
  {
    id: "finance",
    name: "Finance & Crypto",
    description: "Investing, trading, cryptocurrency, and fintech",
    icon: <TrendingUp className="h-6 w-6" />,
    keywords: [
      "crypto",
      "bitcoin",
      "ethereum",
      "finance",
      "investing",
      "trading",
      "fintech",
      "defi",
      "nft",
      "blockchain",
      "web3",
      "stockmarket",
    ],
  },
  {
    id: "content",
    name: "Content Creation",
    description: "Video, writing, podcasting, and creator economy",
    icon: <Video className="h-6 w-6" />,
    keywords: [
      "contentcreator",
      "youtube",
      "podcast",
      "writing",
      "blogging",
      "creator",
      "influencer",
      "socialmedia",
      "vlog",
      "streaming",
    ],
  },
  {
    id: "saas",
    name: "SaaS & Product",
    description: "Building SaaS products and product management",
    icon: <Box className="h-6 w-6" />,
    keywords: [
      "saas",
      "product",
      "productmanagement",
      "b2b",
      "productled",
      "subscription",
      "software",
      "api",
      "microsaas",
    ],
  },
  {
    id: "personal-brand",
    name: "Personal Branding",
    description: "Building your online presence and authority",
    icon: <User className="h-6 w-6" />,
    keywords: [
      "personalbrand",
      "thoughtleader",
      "influencer",
      "personaldevelopment",
      "selfimprovement",
      "career",
      "networking",
      "personalbrand",
    ],
  },
  {
    id: "freelancing",
    name: "Freelancing",
    description: "Freelance work, consulting, and solopreneurship",
    icon: <Briefcase className="h-6 w-6" />,
    keywords: [
      "freelance",
      "consultant",
      "solopreneur",
      "remote work",
      "gig",
      "upwork",
      "fiverr",
      "independent",
      "contractor",
    ],
  },
  {
    id: "tech-news",
    name: "Tech News",
    description: "Latest technology trends and industry updates",
    icon: <Newspaper className="h-6 w-6" />,
    keywords: [
      "technews",
      "tech",
      "technology",
      "innovation",
      "gadgets",
      "bigtech",
      "siliconvalley",
      "techindustry",
    ],
  },
  {
    id: "growth",
    name: "Growth Hacking",
    description: "Rapid growth strategies and experimentation",
    icon: <Zap className="h-6 w-6" />,
    keywords: [
      "growth",
      "growthhacking",
      "acquisition",
      "retention",
      "conversion",
      "growthmarketing",
      "experiments",
      "metrics",
    ],
  },
  {
    id: "sports",
    name: "Sports",
    description: "Professional sports, athletics, and competition",
    icon: <Trophy className="h-6 w-6" />,
    keywords: [
      "sports",
      "football",
      "basketball",
      "soccer",
      "nba",
      "nfl",
      "athletics",
      "esports",
      "fitness",
      "training",
      "mma",
      "tennis",
    ],
  },
  {
    id: "health-fitness",
    name: "Health & Fitness",
    description: "Wellness, exercise, nutrition, and healthy living",
    icon: <Heart className="h-6 w-6" />,
    keywords: [
      "health",
      "fitness",
      "nutrition",
      "wellness",
      "workout",
      "gym",
      "mindfulness",
      "mentalhealth",
      "diet",
      "yoga",
      "running",
      "bodybuilding",
    ],
  },
  {
    id: "art",
    name: "Art",
    description: "Visual arts, illustration, photography, and creative expression",
    icon: <Brush className="h-6 w-6" />,
    keywords: [
      "art",
      "artist",
      "illustration",
      "photography",
      "painting",
      "digitalart",
      "drawing",
      "sculpture",
      "gallery",
      "creative",
      "artcommunity",
    ],
  },
];

export { TOPICS };

export interface TopicsStepProps {
  onNext: (selectedTopics: Topic[]) => void;
  onSelectionChange?: (count: number) => void;
  maxTopics?: number;
}

export function TopicsStep({
  onNext,
  onSelectionChange,
  maxTopics = 3,
}: TopicsStepProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const supabase = createClient();
  const userIdRef = useRef<string | null>(null);

  // Load existing topics from database on mount
  useEffect(() => {
    loadSavedTopics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSavedTopics = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // Cache user ID for subsequent operations
      userIdRef.current = user.id;

      const { data: userTopics } = await supabase
        .from("user_topics")
        .select("topic_id")
        .eq("user_id", user.id);

      if (userTopics && userTopics.length > 0) {
        const savedIds = new Set(userTopics.map((t) => t.topic_id));
        setSelectedIds(savedIds);
      }
    } catch (error) {
      console.error("Failed to load saved topics:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    onSelectionChange?.(selectedIds.size);
  }, [selectedIds.size, onSelectionChange]);

  const toggleTopic = (topicId: string) => {
    const isSelected = selectedIds.has(topicId);
    const previousSelected = new Set(selectedIds);
    const newSelected = new Set(selectedIds);

    if (isSelected) {
      newSelected.delete(topicId);
    } else if (newSelected.size < maxTopics) {
      newSelected.add(topicId);
    } else {
      // Already at max, do nothing
      return;
    }

    // Optimistic update - update UI immediately
    setSelectedIds(newSelected);

    // Perform database operation in background
    (async () => {
      try {
        const userId = userIdRef.current;

        if (!userId) {
          throw new Error("User not authenticated");
        }

        if (isSelected) {
          // Delete from database
          const { error } = await supabase
            .from("user_topics")
            .delete()
            .eq("user_id", userId)
            .eq("topic_id", topicId);

          if (error) throw error;
        } else {
          // Save to database
          const { error } = await supabase.from("user_topics").upsert(
            {
              user_id: userId,
              topic_id: topicId,
            },
            { onConflict: "user_id,topic_id" },
          );

          if (error) throw error;
        }
      } catch (error) {
        console.error("Failed to update topic:", error);
        // Revert to previous state on error
        setSelectedIds(previousSelected);
        toast.error(
          isSelected
            ? "Failed to remove topic selection"
            : "Failed to save topic selection",
        );
      }
    })();
  };

  const saveAndContinue = async () => {
    const selectedTopics = TOPICS.filter((t) => selectedIds.has(t.id));
    onNext(selectedTopics);
  };

  // Expose save function for parent
  useEffect(() => {
    const win = window as unknown as { topicsSave?: () => Promise<void> };
    win.topicsSave = saveAndContinue;
    return () => {
      delete win.topicsSave;
    };
  });

  return (
    <div className="space-y-6">
      {/* Header info */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          Select 1-{maxTopics} topics that interest you most
        </h3>
        <span className="text-sm text-primary font-medium">
          {selectedIds.size}/{maxTopics} selected
        </span>
      </div>

      {/* Topic cards grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {TOPICS.map((topic) => {
            const isSelected = selectedIds.has(topic.id);
            const isDisabled = !isSelected && selectedIds.size >= maxTopics;

            return (
              <button
                key={topic.id}
                onClick={() => toggleTopic(topic.id)}
                disabled={isDisabled}
                className={cn(
                  "relative flex flex-col items-center text-center p-4 rounded-xl border transition-all cursor-pointer",
                  isSelected
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : isDisabled
                      ? "border-muted bg-muted/50 opacity-50 cursor-not-allowed"
                      : "border-border hover:border-primary/50 hover:bg-accent/50",
                )}
              >
                {/* Icon */}
                <div
                  className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center mb-3 transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {topic.icon}
                </div>

                {/* Checkmark for selected */}
                {isSelected && (
                  <div className="absolute top-2 right-2 h-5 w-5 bg-primary rounded-full flex items-center justify-center">
                    <Check className="h-3 w-3 text-primary-foreground" />
                  </div>
                )}

                {/* Text content */}
                <h4 className="font-medium text-sm">{topic.name}</h4>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {topic.description}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Hint text */}
      <p className="text-xs text-muted-foreground text-center">
        We&apos;ll recommend communities based on your selected topics
      </p>
    </div>
  );
}
