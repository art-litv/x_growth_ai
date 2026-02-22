"use client";

import { useIsMobile } from "@/hooks/use-is-mobile";
import { RepliesPageClient } from "./replies-page-client";
import { MobileRepliesPageClient } from "./mobile-replies-page-client";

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

interface RepliesViewSwitcherProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  activeHoursStart: number;
  activeHoursEnd: number;
  twitterCharacterLimit?: number;
  forceRefreshAllowed: boolean;
  forceRefreshRemaining: number;
  forceRefreshLimit: number;
}

export function RepliesViewSwitcher(props: RepliesViewSwitcherProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <MobileRepliesPageClient {...props} />;
  }

  return <RepliesPageClient {...props} />;
}
