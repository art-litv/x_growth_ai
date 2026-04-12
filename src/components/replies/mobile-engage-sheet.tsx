"use client";

import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { RefreshCw } from "lucide-react";
import { REPLY_STYLE_COLORS } from "@/lib/constants/reply-styles";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface Suggestion {
  style: string;
  reply: string;
}

interface MobileEngageSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authorUsername: string;
  twitterCharacterLimit: number;
  isProcessing: boolean;
  suggestions: Suggestion[];
  isLoadingSuggestions: boolean;
  regeneratingStyle: string | null;
  onLoadSuggestions: () => void;
  onRegenerateSuggestion: (style: string) => void;
  onSubmit: (replyText: string) => void;
}

export function MobileEngageSheet({
  open,
  onOpenChange,
  authorUsername,
  twitterCharacterLimit,
  isProcessing,
  suggestions,
  isLoadingSuggestions,
  regeneratingStyle,
  onLoadSuggestions,
  onRegenerateSuggestion,
  onSubmit,
}: MobileEngageSheetProps) {
  const [replyText, setReplyText] = useState("");

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setReplyText("");
      onLoadSuggestions();
    }
    onOpenChange(nextOpen);
  };

  const hasReply = replyText.trim().length > 0;
  const submitLabel = hasReply ? "Reply" : "Close";

  const handleSubmit = () => {
    if (!hasReply) {
      onOpenChange(false);
      return;
    }
    onSubmit(replyText);
    setReplyText("");
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl p-0">
        <SheetHeader className="px-5 pt-5 pb-3">
          <SheetTitle className="text-base">
            Engage with @{authorUsername}
          </SheetTitle>
        </SheetHeader>

        <div className="px-5 pb-6 space-y-4">
          {/* AI Suggestions */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              AI Reply Suggestions
            </p>
            {isLoadingSuggestions ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm py-2">
                <OrbitLoader className="h-4 w-4" />
                Generating suggestions...
              </div>
            ) : suggestions.length > 0 ? (
              <div className="space-y-2">
                {suggestions.map((suggestion, i) => {
                  const colorClass =
                    REPLY_STYLE_COLORS[suggestion.style] || "";
                  const isRegenerating = regeneratingStyle === suggestion.style;
                  return (
                    <Card
                      key={i}
                      className={`cursor-pointer transition-colors py-0 ${
                        replyText === suggestion.reply
                          ? "border-primary bg-primary/5"
                          : "hover:bg-accent"
                      }`}
                      onClick={() => setReplyText(suggestion.reply)}
                    >
                      <CardContent className="p-3 flex gap-2 items-start">
                        <p className="text-sm flex-1 leading-relaxed">
                          {suggestion.reply}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          <Badge className={`text-xs border-0 ${colorClass}`}>
                            {suggestion.style}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRegenerateSuggestion(suggestion.style);
                            }}
                            disabled={isRegenerating}
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${isRegenerating ? "animate-spin" : ""}`}
                            />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={onLoadSuggestions}
                className="w-full"
                disabled={isLoadingSuggestions}
              >
                Generate AI Suggestions
              </Button>
            )}
          </div>

          {/* Reply textarea */}
          <div className="space-y-1">
            <Textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write your reply... (optional)"
              rows={3}
              maxLength={twitterCharacterLimit}
              className="resize-none" />
            <p className="text-xs text-muted-foreground text-right">
              {replyText.length}/{twitterCharacterLimit}
            </p>
          </div>

          {/* Submit / Cancel */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
              disabled={isProcessing}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={handleSubmit}
              disabled={isProcessing || replyText.length > twitterCharacterLimit}
            >
              {isProcessing ? (
                <OrbitLoader className="h-4 w-4 mr-2" />
              ) : null}
              {submitLabel}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
