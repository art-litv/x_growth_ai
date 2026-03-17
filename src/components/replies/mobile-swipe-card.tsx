"use client";

import { useRef } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Flame,
  ExternalLink,
  Users,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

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

interface MobileSwipeCardProps {
  post: QueuedPost;
  isNew: boolean;
  canGoBack: boolean;
  isProcessing: boolean;
  isUnavailable: boolean;
  onSkip: () => void;
  onEngage: () => void;
  onGoBack: () => void;
}

const SWIPE_THRESHOLD = 120;

export function MobileSwipeCard({
  post,
  isNew,
  canGoBack,
  isProcessing,
  isUnavailable,
  onSkip,
  onEngage,
  onGoBack,
}: MobileSwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 0, 200], [-12, 0, 12]);
  const skipOpacity = useTransform(x, [-SWIPE_THRESHOLD, -40], [1, 0]);
  const engageOpacity = useTransform(x, [40, SWIPE_THRESHOLD], [0, 1]);
  const isDragging = useRef(false);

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

  const postContent = post.post_content
    .replace(/https?:\/\/t\.co\/\S+/g, "")
    .trim();

  return (
    <div className="relative w-full">
      {/* Swipeable card */}
      <div className="px-4 pb-4">
        <motion.div
          key={post.id}
          style={{ x, rotate }}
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
          {/* SKIP overlay */}
          <motion.div
            style={{ opacity: skipOpacity }}
            className="absolute inset-0 rounded-2xl bg-red-500/15 flex items-center justify-end pr-8 pointer-events-none z-10"
          >
            <div className="border-4 border-red-500 rounded-lg px-3 py-1 rotate-12">
              <span className="text-red-500 font-black text-2xl tracking-wider">
                SKIP
              </span>
            </div>
          </motion.div>

          {/* ENGAGE overlay */}
          <motion.div
            style={{ opacity: engageOpacity }}
            className="absolute inset-0 rounded-2xl bg-green-500/15 flex items-center justify-start pl-8 pointer-events-none z-10"
          >
            <div className="border-4 border-green-500 rounded-lg px-3 py-1 -rotate-12">
              <span className="text-green-500 font-black text-2xl tracking-wider">
                ENGAGE
              </span>
            </div>
          </motion.div>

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
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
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

              {/* Post content */}
              <p className="text-sm whitespace-pre-wrap leading-relaxed">
                {postContent.split(/(#\w+)/g).map((part, i) =>
                  part.startsWith("#") ? (
                    <span key={i} className="text-primary">
                      {part}
                    </span>
                  ) : (
                    part
                  ),
                )}
              </p>

              {/* Media */}
              {post.post_media_urls && post.post_media_urls.length > 0 && (
                <div className="grid gap-2">
                  {post.post_media_urls.map((url, index) => (
                    <img
                      key={index}
                      src={url}
                      alt={`Post media ${index + 1}`}
                      className="rounded-xl max-h-56 w-full object-cover"
                    />
                  ))}
                </div>
              )}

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

              {/* Swipe hint */}
              <div className="flex justify-between text-xs text-muted-foreground/60 pt-2">
                <span>← Skip</span>
                <span>Engage →</span>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
