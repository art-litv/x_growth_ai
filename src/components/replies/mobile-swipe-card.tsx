"use client";

import { useEffect, useRef } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useTransform,
  animate,
} from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { Flame, ExternalLink, Users, AlertTriangle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ReplyGuyPostBody } from "./reply-guy-post-body";

import { OrbitLoader } from "@/components/ui/orbit-loader";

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

interface MobileSwipeCardProps {
  post: QueuedPost;
  isNew: boolean;
  isProcessing: boolean;
  isUnavailable: boolean;
  onSkip: () => void;
  onEngage: () => void;
}

const SWIPE_THRESHOLD = 120;

export function MobileSwipeCard({
  post,
  isNew,
  isProcessing,
  isUnavailable,
  onSkip,
  onEngage,
}: MobileSwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 0, 200], [-12, 0, 12]);
  const skipOpacity = useTransform(x, [-SWIPE_THRESHOLD, -24, 0], [1, 0.28, 0]);
  const engageOpacity = useTransform(x, [0, 24, SWIPE_THRESHOLD], [0, 0.28, 1]);
  const skipInsetAlpha = useTransform(
    x,
    [-SWIPE_THRESHOLD, -24, 0],
    [0.6, 0.24, 0],
  );
  const engageInsetAlpha = useTransform(
    x,
    [0, 24, SWIPE_THRESHOLD],
    [0, 0.24, 0.6],
  );
  const cardGlow = useMotionTemplate`
    inset 64px 0 88px -32px rgba(239, 68, 68, ${skipInsetAlpha}),
    inset -64px 0 88px -32px rgba(34, 197, 94, ${engageInsetAlpha})
  `;
  const isDragging = useRef(false);

  useEffect(() => {
    x.set(0);
    isDragging.current = false;
  }, [post.id, x]);

  const handleDragEnd = async () => {
    const currentX = x.get();
    if (currentX < -SWIPE_THRESHOLD) {
      // Swipe left → skip
      await animate(x, -500, { duration: 0.2 });
      onSkip();
    } else if (currentX > SWIPE_THRESHOLD) {
      // Swipe right → engage
      await animate(x, 500, { duration: 0.2 });
      onEngage();
      // Spring back after sheet opens
      animate(x, 0, { type: "spring", stiffness: 300, damping: 30 });
    } else {
      // Spring back to center
      animate(x, 0, { type: "spring", stiffness: 300, damping: 30 });
    }
    isDragging.current = false;
  };

  return (
    <div className="relative w-full">
      {/* Swipeable card */}
      <div className="px-4 pb-4">
        <motion.div
          key={post.id}
          style={{ x, rotate, boxShadow: cardGlow }}
          drag={isUnavailable ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.7}
          onDragStart={() => { isDragging.current = true; }}
          onDragEnd={handleDragEnd}
          className="relative z-10 w-full bg-card border rounded-2xl shadow-sm select-none touch-pan-y"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
        >
          {/* Left-side skip highlight */}
          <motion.div
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[78%] rounded-l-2xl bg-gradient-to-r from-red-500/80 via-red-500/45 to-transparent" />

          {/* Right-side engage highlight */}
          <motion.div
            style={{ opacity: engageOpacity }}
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-[78%] rounded-r-2xl bg-gradient-to-l from-green-500/80 via-green-500/45 to-transparent" />

          {isUnavailable ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <div className="space-y-2">
                <p className="font-medium text-lg">Post No Longer Available</p>
                <p className="text-sm text-muted-foreground">
                  This post has been deleted or is no longer accessible on X.
                </p>
              </div>
              <Button
                onClick={onSkip}
                disabled={isProcessing}
                className="mt-2"
              >
                {isProcessing ? (
                  <OrbitLoader className="h-4 w-4 mr-2" />
                ) : null}
                Skip Post
              </Button>
            </div>
          ) : (
            <div className="p-5 space-y-4">
              {/* New badge */}
              {isNew && (
                <div className="flex justify-end">
                  <Badge className="gap-1 bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                    <Flame className="h-3 w-3 fill-red-600 dark:fill-red-400" />
                    New
                  </Badge>
                </div>
              )}

              {/* Author */}
              <div className="flex items-start gap-3">
                <Avatar className="h-11 w-11 shrink-0">
                  <AvatarImage
                    src={post.twitter_author_avatar_url || undefined}
                  />
                  <AvatarFallback>
                    {post.twitter_author_username[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm leading-tight truncate">
                      {post.twitter_author_display_name ||
                        post.twitter_author_username}
                    </span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-muted-foreground text-xs">
                        @{post.twitter_author_username}
                      </span>
                      <a
                        href={`https://twitter.com/${post.twitter_author_username}/status/${post.twitter_post_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted-foreground"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {post.twitter_created_at && (
                      <span className="text-xs text-muted-foreground mt-0.5">
                        {formatDistanceToNow(new Date(post.twitter_created_at), {
                          addSuffix: true,
                        })}
                      </span>
                    )}
                  </div>
                </div>
                {post.twitter_author_follower_count !== null &&
                  post.twitter_author_follower_count !== undefined &&
                  post.twitter_author_follower_count > 0 && (
                    <div className="flex items-center gap-1 text-muted-foreground shrink-0">
                      <Users className="h-3.5 w-3.5" />
                      <span className="text-xs">
                        {post.twitter_author_follower_count.toLocaleString()}
                      </span>
                    </div>
                  )}
              </div>

              <ReplyGuyPostBody
                content={post.post_content}
                media={post.post_media}
                mediaUrls={post.post_media_urls}
                tweetId={post.twitter_post_id}
                isQuoteReply={post.is_quote_reply}
                textClassName="text-sm whitespace-pre-wrap leading-relaxed"
                mediaClassName="rounded-xl max-h-56 w-full object-cover"
                compact
              />

              {/* Source badges */}
              <div className="flex flex-wrap gap-2">
                {post.source_type === "community" && post.source_keyword && (
                  <Badge variant="secondary">{post.source_keyword}</Badge>
                )}
                {post.source_type === "author" && post.source_keyword && (
                  <Badge variant="secondary">{post.source_keyword}</Badge>
                )}
                {(post.source_type === "topic" ||
                  post.source_type === "keyword") &&
                  post.source_keyword &&
                  post.source_keyword
                    .split(/ OR |, /)
                    .map((keyword, idx) => (
                      <Badge key={idx} variant="outline">
                        #{keyword.replace("#", "")}
                      </Badge>
                    ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
