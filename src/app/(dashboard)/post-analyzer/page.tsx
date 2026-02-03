"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Link as LinkIcon,
  Sparkles,
  Zap,
  Lightbulb,
  MousePointerClick,
  Loader2,
  Heart,
  Repeat2,
  BarChart3,
  Quote,
  Search,
} from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface PostAnalysis {
  author: {
    name: string;
    username: string;
    avatarUrl?: string;
  };
  content: string;
  metrics: {
    likes: number;
    retweets: number;
    views: number;
  };
  breakdown: {
    hook: {
      text: string;
      analysis: string;
    };
    value: {
      text: string;
      analysis: string;
    };
    cta: {
      text: string;
      analysis: string;
    };
  };
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toString();
}

export default function PostAnalyzerPage() {
  const [url, setUrl] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<PostAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (!url.trim()) {
      setError("Please enter a valid X.com URL");
      return;
    }

    const tweetIdMatch = url.match(/status\/(\d+)/);
    if (!tweetIdMatch) {
      setError(
        "Invalid X.com URL. Please paste a URL like: https://x.com/user/status/123456789",
      );
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setAnalysis(null);

    try {
      const response = await fetch("/api/posts/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to analyze post");
      }

      const data = await response.json();
      setAnalysis(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze post");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="p-6 mx-auto">
      <PageTitle
        title="Post Analyzer"
        description="Paste an X.com URL to dissect its structure and extract the hook, value, and CTA."
        infoTooltip="Analyze viral posts to understand what makes them successful. The hook grabs attention, the value delivers the content, and the CTA drives engagement."
      />

      <div className="mt-8">
        <label className="text-sm font-medium mb-2 block">X Post URL</label>
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Input
              placeholder="https://x.com/elonmusk/status/17654321"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
              className="pr-10"
            />
            <LinkIcon className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          </div>
          <Button
            onClick={handleAnalyze}
            disabled={isAnalyzing}
            className="gap-2"
          >
            {isAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Analyze
          </Button>
        </div>
        {error && <p className="text-destructive text-sm mt-2">{error}</p>}

        {/* Empty State / Placeholder */}
        {!analysis && !isAnalyzing && (
          <div className="mt-8 p-12 border border-dashed rounded-lg flex flex-col items-center justify-center text-muted-foreground">
            <Search className="h-12 w-12 mb-4 opacity-50" />
            <p className="text-lg font-medium">
              Your results will be shown here
            </p>
            <p className="text-sm">
              Enter an X.com URL above to analyze a post
            </p>
          </div>
        )}

        {/* Analysis Results */}
        {analysis && (
          <div className="space-y-6 mt-4">
            {/* Original Post Card */}
            <Card>
              <CardContent className="px-6">
                <div className="flex items-start gap-3 mb-4">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={analysis.author.avatarUrl} />
                    <AvatarFallback>
                      {analysis.author.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {analysis.author.name}
                      </span>
                      <Quote className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <span className="text-sm text-muted-foreground">
                      @{analysis.author.username}
                    </span>
                  </div>
                </div>

                {/* Post content with highlighted sections */}
                <div className="space-y-1 mb-4">
                  {analysis.breakdown.hook.text && (
                    <p>
                      <span className="bg-yellow-500/30 text-yellow-700 px-1 rounded">
                        {analysis.breakdown.hook.text}
                      </span>
                    </p>
                  )}
                  {analysis.breakdown.value.text && (
                    <p>
                      <span className="bg-blue-500/30 text-blue-700 px-1 rounded">
                        {analysis.breakdown.value.text}
                      </span>
                    </p>
                  )}
                  {analysis.breakdown.cta.text && (
                    <p>
                      <span className="bg-pink-500/30 text-pink-700 px-1 rounded">
                        {analysis.breakdown.cta.text}
                      </span>
                    </p>
                  )}
                </div>

                {/* Metrics */}
                <div className="flex items-center gap-6 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Heart className="h-4 w-4" />
                    {formatNumber(analysis.metrics.likes)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Repeat2 className="h-4 w-4" />
                    {formatNumber(analysis.metrics.retweets)}
                  </span>
                  <span className="flex items-center gap-1">
                    <BarChart3 className="h-4 w-4" />
                    {formatNumber(analysis.metrics.views)}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Breakdown Sections */}
            <div className="space-y-4">
              {/* The Hook */}
              <BreakdownSection
                title="THE HOOK"
                icon={<Zap className="h-4 w-4" />}
                color="yellow"
                analysis={analysis.breakdown.hook.analysis}
              />

              {/* The Value */}
              <BreakdownSection
                title="THE VALUE"
                icon={<Lightbulb className="h-4 w-4" />}
                color="blue"
                analysis={analysis.breakdown.value.analysis}
              />

              {/* The CTA */}
              <BreakdownSection
                title="THE CTA"
                icon={<MousePointerClick className="h-4 w-4" />}
                color="pink"
                analysis={analysis.breakdown.cta.analysis}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface BreakdownSectionProps {
  title: string;
  icon: React.ReactNode;
  color: "yellow" | "blue" | "pink";
  analysis: string;
}

function BreakdownSection({
  title,
  icon,
  color,
  analysis,
}: BreakdownSectionProps) {
  const colorStyles = {
    yellow: {
      border: "border-l-yellow-500",
      text: "text-yellow-500",
      bg: "bg-yellow-500/10",
    },
    blue: {
      border: "border-l-blue-500",
      text: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    pink: {
      border: "border-l-pink-500",
      text: "text-pink-500",
      bg: "bg-pink-500/10",
    },
  };

  const styles = colorStyles[color];

  return (
    <div className={cn("border-l-4 pl-4 py-2", styles.border)}>
      <div className={cn("flex items-center gap-2 mb-2", styles.text)}>
        {icon}
        <span className="text-sm font-semibold tracking-wide">{title}</span>
      </div>
      <p className="text-sm text-muted-foreground">{analysis}</p>
    </div>
  );
}
