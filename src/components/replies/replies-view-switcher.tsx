"use client";

import { useIsMobile } from "@/hooks/use-is-mobile";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { RepliesPageClient } from "./replies-page-client";
import { MobileRepliesPageClient } from "./mobile-replies-page-client";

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

interface RepliesViewSwitcherProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  twitterCharacterLimit?: number;
  dailyFetchesRemaining: number;
  dailyFetchLimit: number;
}

export function RepliesViewSwitcher(props: RepliesViewSwitcherProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <MobileRepliesPageClient {...props} />;
  }

  return <RepliesPageClient {...props} />;
}
