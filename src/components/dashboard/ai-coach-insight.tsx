"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, Calendar, Crown, Lock } from "lucide-react";

interface AICoachInsightProps {
  insightText: string | null;
  actionText?: string | null;
  actionTime?: string | null;
  onScheduleClick?: () => void;
  locked?: boolean;
}

const FALLBACK_TIPS = [
  "Consistency is key — posting at least once a day keeps your audience engaged and helps the algorithm surface your content.",
  "Engage with 5-10 accounts in your niche before posting. Early interactions boost your post's initial reach.",
  "Posts with a strong hook in the first line get 2-3x more engagement. Lead with a bold claim, question, or surprising stat.",
  "Reply to trending posts in your niche to get discovered by new audiences. Quality replies can drive more followers than original posts.",
  "Analyze which of your recent posts got the most engagement and double down on that format and topic.",
];

function getTodayFallbackTip(): string {
  // Rotate daily based on day-of-year so the user sees a different tip each day
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor(
    (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );
  return FALLBACK_TIPS[dayOfYear % FALLBACK_TIPS.length];
}

export function AICoachInsight({
  insightText,
  actionText,
  actionTime,
  onScheduleClick,
  locked,
}: AICoachInsightProps) {
  const router = useRouter();
  const hasAction = actionText && actionTime;
  const displayText = insightText || getTodayFallbackTip();

  if (locked) {
    return (
      <Card className="bg-gradient-to-br from-muted/30 to-muted/50 border-muted-foreground/20 flex-1/2 gap-0 relative overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-muted-foreground" />
            AI Coach Insight
            <Lock className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Get daily AI-powered insights about your posting performance,
            optimal times, and growth strategies.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="w-full gap-2"
            onClick={() => router.push("/settings/billing")}
          >
            <Crown className="h-4 w-4 text-amber-500" />
            Upgrade to Pro
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20 flex-1/2 gap-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          {insightText ? "AI Coach Insight" : "Daily Growth Tip"}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {displayText}
        </p>
        {hasAction && (
          <Button
            variant="secondary"
            size="sm"
            className="w-full gap-2"
            onClick={onScheduleClick}
          >
            <Calendar className="h-4 w-4" />
            {actionText}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
