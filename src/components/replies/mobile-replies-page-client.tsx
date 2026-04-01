"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { MobileSwipeCard } from "./mobile-swipe-card";
import { MobileEngageSheet } from "./mobile-engage-sheet";
import { useReplyQueue } from "@/hooks/use-reply-queue";
import { EngageNewPosts } from "./engage-new-posts";
import { Loader2 } from "lucide-react";

interface QueuedPost {
  id: string;
  twitter_post_id: string;
  twitter_author_username: string;
  twitter_author_display_name: string | null;
  twitter_author_avatar_url: string | null;
  post_content: string;
  post_media: ReplyGuyMediaItem[] | null;
  post_media_urls: string[] | null;
  source_type: string;
  source_keyword: string | null;
  fetched_at: string | null;
  twitter_created_at: string | null;
  expires_at: string;
  reply_suggestions: string[] | null;
  status: string;
  twitter_author_follower_count: number | null;
  is_quote_reply?: boolean | null;
}

interface MobileRepliesPageClientProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  twitterCharacterLimit?: number;
  dailyFetchesRemaining: number;
  dailyFetchLimit: number;
}

export function MobileRepliesPageClient({
  initialQueue,
  twitterCharacterLimit = 280,
  dailyFetchesRemaining,
  dailyFetchLimit,
}: MobileRepliesPageClientProps) {
  const [engageSheetOpen, setEngageSheetOpen] = useState(false);
  const [nextPostLoadingVisible, setNextPostLoadingVisible] = useState(false);
  const [pendingAdvanceFromId, setPendingAdvanceFromId] = useState<
    string | null
  >(null);

  const rq = useReplyQueue({
    initialQueue,
    twitterCharacterLimit,
    mobileMode: true,
  });

  const displayPost = rq.currentPost ?? rq.queue[0] ?? null;

  const startNextPostLoading = useCallback((postId: string) => {
    setPendingAdvanceFromId(postId);
    setNextPostLoadingVisible(true);
  }, []);

  const completeNextPostLoading = useCallback(() => {
    window.setTimeout(() => {
      setNextPostLoadingVisible(false);
      setPendingAdvanceFromId(null);
    }, 180);
  }, []);

  useEffect(() => {
    if (!pendingAdvanceFromId) return;

    if (displayPost && displayPost.id !== pendingAdvanceFromId) {
      const timeout = window.setTimeout(() => {
        completeNextPostLoading();
      }, 0);

      return () => window.clearTimeout(timeout);
    }

    if (!displayPost && rq.queue.length === 0 && !rq.isProcessing) {
      const timeout = window.setTimeout(() => {
        completeNextPostLoading();
      }, 0);

      return () => window.clearTimeout(timeout);
    }

    if (!rq.isProcessing && displayPost?.id === pendingAdvanceFromId) {
      const timeout = window.setTimeout(() => {
        setNextPostLoadingVisible(false);
        setPendingAdvanceFromId(null);
      }, 200);

      return () => window.clearTimeout(timeout);
    }
  }, [
    completeNextPostLoading,
    displayPost,
    pendingAdvanceFromId,
    rq.isProcessing,
    rq.queue.length,
  ]);

  const handleEngageSubmit = async (replyText: string, shouldLike: boolean) => {
    if (displayPost) {
      startNextPostLoading(displayPost.id);
    }
    if (shouldLike) await rq.handleReaction("like");
    const replySaved = replyText ? await rq.handleReply(replyText) : false;
    if (shouldLike || replySaved) {
      rq.moveToNext();
    }
  };

  if (!displayPost) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-16 text-center">
        <EngageNewPosts
          dailyFetchesRemaining={dailyFetchesRemaining}
          dailyFetchLimit={dailyFetchLimit}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[calc(100svh-8rem)]">
      <div className="w-full space-y-3">
        {nextPostLoadingVisible ? (
          <div className="px-4">
            <div className="flex items-center gap-2 rounded-xl border bg-card/70 px-3 py-2.5 text-sm text-muted-foreground shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading next post...</span>
            </div>
          </div>
        ) : null}
        <MobileSwipeCard
          key={displayPost.id}
          post={displayPost}
          isNew={!!rq.isNew}
          isProcessing={rq.isProcessing}
          isUnavailable={rq.isCurrentPostUnavailable}
          onSkip={() => {
            startNextPostLoading(displayPost.id);
            return rq.handleReaction("skip");
          }}
          onEngage={() => setEngageSheetOpen(true)}
        />
        <MobileEngageSheet
          open={engageSheetOpen}
          onOpenChange={setEngageSheetOpen}
          authorUsername={displayPost.twitter_author_username}
          twitterCharacterLimit={twitterCharacterLimit}
          isProcessing={rq.isProcessing}
          suggestions={rq.suggestions}
          isLoadingSuggestions={rq.isLoadingSuggestions}
          regeneratingStyle={rq.regeneratingStyle}
          onLoadSuggestions={() => rq.loadSuggestions()}
          onRegenerateSuggestion={rq.regenerateSuggestion}
          onSubmit={handleEngageSubmit}
        />
      </div>
    </div>
  );
}
