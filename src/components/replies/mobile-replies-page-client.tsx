"use client";

import { useState } from "react";
import { MobileSwipeCard } from "./mobile-swipe-card";
import { MobileEngageSheet } from "./mobile-engage-sheet";
import { useReplyQueue } from "@/hooks/use-reply-queue";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Clock, AlertCircle } from "lucide-react";

interface QueuedPost {
  id: string;
  twitter_post_id: string;
  twitter_author_username: string;
  twitter_author_display_name: string | null;
  twitter_author_avatar_url: string | null;
  post_content: string;
  post_media_urls: string[] | null;
  source_type: string;
  source_keyword: string | null;
  fetched_at: string | null;
  twitter_created_at: string | null;
  expires_at: string;
  reply_suggestions: string[] | null;
  status: string;
  twitter_author_follower_count: number | null;
}

interface MobileRepliesPageClientProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  activeHoursStart: number;
  activeHoursEnd: number;
  twitterCharacterLimit?: number;
  forceRefreshAllowed: boolean;
  forceRefreshRemaining: number;
  forceRefreshLimit: number;
}

export function MobileRepliesPageClient({
  initialQueue,
  userTimezone,
  activeHoursStart,
  activeHoursEnd,
  twitterCharacterLimit = 280,
  forceRefreshAllowed,
  forceRefreshRemaining,
  forceRefreshLimit,
}: MobileRepliesPageClientProps) {
  const [engageSheetOpen, setEngageSheetOpen] = useState(false);

  const rq = useReplyQueue({
    initialQueue,
    userTimezone,
    activeHoursStart,
    activeHoursEnd,
    twitterCharacterLimit,
    forceRefreshAllowed,
    forceRefreshRemaining,
    forceRefreshLimit,
    mobileMode: true,
  });

  const handleEngageSubmit = async (replyText: string, shouldLike: boolean) => {
    if (shouldLike) await rq.handleReaction("like");
    if (replyText) await rq.handleReply(replyText);
    rq.moveToNext();
  };

  if (!rq.currentPost) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-16 text-center">
        <div className="space-y-2">
          <p className="font-medium">No posts in queue</p>
          <p className="text-sm text-muted-foreground">
            Posts are added automatically every hour during your active hours.
          </p>
        </div>

        {forceRefreshAllowed && (
          <div className="space-y-2">
            <Button
              onClick={rq.handleForceRefresh}
              disabled={rq.isRefreshing || rq.refreshesRemaining <= 0}
              className="gap-2"
            >
              {rq.isRefreshing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {rq.isRefreshing ? "Fetching..." : "Fetch New Posts"}
            </Button>
            <p className="text-xs text-muted-foreground">
              {rq.refreshesRemaining} of {forceRefreshLimit} refreshes remaining
              today
            </p>
          </div>
        )}

        {rq.isWithinActiveHours ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>
              Next scan in{" "}
              <strong className="text-foreground">
                {rq.timeUntilNextFetch}
              </strong>
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
              <AlertCircle className="h-4 w-4" />
              <span>
                Outside active hours ({activeHoursStart}:00 –{" "}
                {activeHoursEnd}:00)
              </span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>
                Next scan in{" "}
                <strong className="text-foreground">{rq.nextActiveTime}</strong>
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[calc(100svh-8rem)]">
      <div className="w-full">
      <MobileSwipeCard
        post={rq.currentPost}
        isNew={!!rq.isNew}
        canGoBack={rq.canGoBack}
        isProcessing={rq.isProcessing}
        isUnavailable={rq.isCurrentPostUnavailable}
        onSkip={() => rq.handleReaction("skip")}
        onEngage={() => setEngageSheetOpen(true)}
        onGoBack={rq.goBack}
      />
      <MobileEngageSheet
        open={engageSheetOpen}
        onOpenChange={setEngageSheetOpen}
        authorUsername={rq.currentPost.twitter_author_username}
        twitterCharacterLimit={twitterCharacterLimit}
        isLiked={rq.isCurrentPostLiked}
        isProcessing={rq.isProcessing}
        suggestions={rq.suggestions}
        isLoadingSuggestions={rq.isLoadingSuggestions}
        regeneratingStyle={rq.regeneratingStyle}
        onToggleLike={() => rq.handleReaction("like")}
        onLoadSuggestions={() => rq.loadSuggestions()}
        onRegenerateSuggestion={rq.regenerateSuggestion}
        onSubmit={handleEngageSubmit}
      />
      </div>
    </div>
  );
}
