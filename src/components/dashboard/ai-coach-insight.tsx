"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, Calendar } from "lucide-react";

interface AICoachInsightProps {
  insightText: string;
  actionText?: string | null;
  actionTime?: string | null;
  onScheduleClick?: () => void;
}

export function AICoachInsight({
  insightText,
  actionText,
  actionTime,
  onScheduleClick,
}: AICoachInsightProps) {
  const hasAction = actionText && actionTime;

  return (
    <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20 flex-1/2">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          AI Coach Insight
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground leading-relaxed">
          {insightText}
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
