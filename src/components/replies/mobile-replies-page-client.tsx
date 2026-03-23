"use client";

import { useState } from "react";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { MobileSwipeCard } from "./mobile-swipe-card";
import { MobileEngageSheet } from "./mobile-engage-sheet";
import { useReplyQueue } from "@/hooks/use-reply-queue";
import { EngageNewPosts } from "./engage-new-posts";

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
  userTimezone,
  twitterCharacterLimit = 280,
  dailyFetchesRemaining,
  dailyFetchLimit,
}: MobileRepliesPageClientProps) {
  const [engageSheetOpen, setEngageSheetOpen] = useState(false);

  const rq = useReplyQueue({
    initialQueue,
    userTimezone,
    twitterCharacterLimit,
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
        <EngageNewPosts
          dailyFetchesRemaining={dailyFetchesRemaining}
          dailyFetchLimit={dailyFetchLimit}
        />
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
