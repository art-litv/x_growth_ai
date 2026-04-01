"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { useReplyGuy } from "@/components/reply-guy/reply-guy-context";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";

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

interface UseReplyQueueProps {
  initialQueue: QueuedPost[];
  twitterCharacterLimit?: number;
  mobileMode?: boolean;
}

export function useReplyQueue({
  initialQueue,
  mobileMode = false,
}: UseReplyQueueProps) {
  const { decrementQueueCount, setQueueCount } = useReplyGuy();

  const [queue, setQueue] = useState(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggestions, setSuggestions] = useState<
    { style: string; reply: string }[]
  >([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [canGoBack, setCanGoBack] = useState(false);
  const [lastRemovedPost, setLastRemovedPost] = useState<QueuedPost | null>(
    null,
  );
  const [isSkippingAll, setIsSkippingAll] = useState(false);
  const [repliedPostIds, setRepliedPostIds] = useState<Set<string>>(new Set());
  const [unavailablePostIds, setUnavailablePostIds] = useState<Set<string>>(
    new Set(),
  );
  const [regeneratingStyle, setRegeneratingStyle] = useState<string | null>(
    null,
  );

  // Stable key to detect when server data actually changes
  const initialQueueKey = useMemo(
    () => initialQueue.map((p) => p.id).join(","),
    [initialQueue],
  );

  // Sync queue and index when initialQueue changes (e.g. after router.refresh())
  useEffect(() => {
    setQueue(initialQueue);
    setCurrentIndex(0);
    setQueueCount(initialQueue.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQueueKey, setQueueCount]);

  useEffect(() => {
    if (queue.length === 0) {
      setCurrentIndex(0);
      return;
    }

    setCurrentIndex((prev) => Math.min(prev, queue.length - 1));
  }, [queue.length]);

  const currentPost =
    queue.length > 0
      ? queue[Math.min(currentIndex, queue.length - 1)]
      : undefined;

  // Queue expiry timer: check every 60s if youngest post is >2 hours old
  useEffect(() => {
    if (queue.length === 0) return;

    const checkExpiry = () => {
      const youngestCreatedAt = queue.reduce((latest, post) => {
        const t = post.twitter_created_at
          ? new Date(post.twitter_created_at).getTime()
          : 0;
        return t > latest ? t : latest;
      }, 0);

      const twoHoursMs = 2 * 60 * 60 * 1000;
      if (youngestCreatedAt > 0 && Date.now() - youngestCreatedAt > twoHoursMs) {
        setQueue([]);
        setCurrentIndex(0);
        setQueueCount(0);
      }
    };

    const interval = setInterval(checkExpiry, 60000);
    return () => clearInterval(interval);
  }, [queue, setQueueCount]);

  const moveToNext = useCallback(() => {
    if (!currentPost) return;

    setSuggestions([]);
    const removalIndex = queue.findIndex((post) => post.id === currentPost.id);
    if (removalIndex === -1) return;

    const nextQueue = queue.filter((post) => post.id !== currentPost.id);
    const nextIndex =
      nextQueue.length === 0 ? 0 : Math.min(removalIndex, nextQueue.length - 1);

    setQueue(nextQueue);
    setLastRemovedPost(currentPost);
    decrementQueueCount();

    if (nextQueue.length === 0) {
      setCurrentIndex(0);
      setCanGoBack(false);
    } else {
      setCurrentIndex(nextIndex);
      setCanGoBack(true);
    }
  }, [queue, currentPost, decrementQueueCount]);

  const handleReaction = useCallback(
    async (reaction: "like" | "dislike" | "skip") => {
      if (!currentPost || isProcessing) return;

      setIsProcessing(true);
      try {
        const response = await fetch("/api/queue/react", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postId: currentPost.id,
            twitterPostId: currentPost.twitter_post_id,
            reaction,
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          if (data.code === "POST_UNAVAILABLE") {
            setUnavailablePostIds((prev) => new Set(prev).add(currentPost.id));
            toast.error("This post is no longer available on X");
            return;
          }
          throw new Error("Failed to react");
        }

        if (reaction === "like") {
          setLikedPostIds((prev) => new Set(prev).add(currentPost.id));
          toast.success("Liked!");
          // In mobile mode, sheet controls advancement. In desktop mode, auto-advance if also replied.
          if (!mobileMode && repliedPostIds.has(currentPost.id)) {
            moveToNext();
          }
        } else {
          // Skip/dislike always moves to next
          moveToNext();
        }
      } catch (error) {
        toast.error("Failed to process reaction");
        console.error(error);
      } finally {
        setIsProcessing(false);
      }
    },
    [currentPost, isProcessing, mobileMode, repliedPostIds, moveToNext],
  );

  const goBack = useCallback(() => {
    if (canGoBack && lastRemovedPost) {
      setSuggestions([]);
      setQueue((prev) => [lastRemovedPost, ...prev]);
      setCurrentIndex(0);
      setLastRemovedPost(null);
      setCanGoBack(false);
    }
  }, [canGoBack, lastRemovedPost]);

  const removeLike = useCallback(async () => {
    if (!currentPost) return;

    try {
      await fetch("/api/queue/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: currentPost.id,
          twitterPostId: currentPost.twitter_post_id,
          reaction: "unlike",
        }),
      });

      setLikedPostIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(currentPost.id);
        return newSet;
      });

      toast.success("Like removed!");
    } catch (error) {
      console.error("Failed to remove like:", error);
      toast.error("Failed to remove like");
    }
  }, [currentPost]);

  const loadSuggestions = useCallback(
    async (force = false) => {
      if (!currentPost || (!force && suggestions.length > 0)) return;

      setIsLoadingSuggestions(true);
      try {
        const response = await fetch("/api/queue/suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postContent: currentPost.post_content,
            authorUsername: currentPost.twitter_author_username,
            imageUrls: currentPost.post_media_urls || [],
          }),
        });

        if (!response.ok) throw new Error("Failed to generate suggestions");

        const data = await response.json();
        setSuggestions(data.suggestions);
      } catch (error) {
        toast.error("Failed to generate reply suggestions");
        console.error(error);
      } finally {
        setIsLoadingSuggestions(false);
      }
    },
    [currentPost, suggestions.length],
  );

  const regenerateSuggestion = useCallback(
    async (styleName: string) => {
      if (!currentPost || regeneratingStyle) return;

      setRegeneratingStyle(styleName);
      try {
        const response = await fetch("/api/queue/suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postContent: currentPost.post_content,
            authorUsername: currentPost.twitter_author_username,
            imageUrls: currentPost.post_media_urls || [],
            style: styleName,
          }),
        });

        if (!response.ok) throw new Error("Failed to regenerate suggestion");

        const data = await response.json();
        setSuggestions((prev) =>
          prev.map((s) => (s.style === styleName ? data.suggestion : s)),
        );
      } catch (error) {
        toast.error("Failed to regenerate suggestion");
        console.error(error);
      } finally {
        setRegeneratingStyle(null);
      }
    },
    [currentPost, regeneratingStyle],
  );

  const handleReply = useCallback(
    async (replyText: string) => {
      if (!currentPost || !replyText.trim()) return false;

      const twitterUrl = `https://x.com/intent/post?in_reply_to=${currentPost.twitter_post_id}&text=${encodeURIComponent(replyText)}`;
      window.open(twitterUrl, "_blank");

      try {
        const response = await fetch("/api/queue/mark-replied", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postId: currentPost.id,
            twitterPostId: currentPost.twitter_post_id,
          }),
        });

        if (!response.ok) {
          throw new Error("Failed to persist replied post");
        }

        setRepliedPostIds((prev) => new Set([...prev, currentPost.id]));
        toast.success("Opening X to post your reply...");

        // In mobile mode, sheet controls advancement. In desktop mode, auto-advance if also liked.
        if (!mobileMode && likedPostIds.has(currentPost.id)) {
          moveToNext();
        }
        return true;
      } catch (error) {
        toast.error("Reply opened on X, but queue state was not saved");
        console.error(error);
        return false;
      }
    },
    [currentPost, mobileMode, likedPostIds, moveToNext],
  );

  const skipAllPosts = useCallback(async () => {
    if (isSkippingAll) return;

    setIsSkippingAll(true);
    try {
      const response = await fetch("/api/queue/skip-all", {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to skip posts");

      toast.success("All posts skipped");
      setQueue([]);
      setCurrentIndex(0);
      setQueueCount(0);
    } catch (error) {
      toast.error("Failed to skip posts");
      console.error(error);
    } finally {
      setIsSkippingAll(false);
    }
  }, [isSkippingAll, setQueueCount]);

  const isCurrentPostLiked = currentPost
    ? likedPostIds.has(currentPost.id)
    : false;
  const isCurrentPostUnavailable = currentPost
    ? unavailablePostIds.has(currentPost.id)
    : false;
  const isNew =
    currentPost?.twitter_created_at &&
    Date.now() - new Date(currentPost.twitter_created_at).getTime() <
      30 * 60 * 1000;

  return {
    // Queue state
    queue,
    currentIndex,
    currentPost,
    canGoBack,
    lastRemovedPost,
    isNew,
    isCurrentPostLiked,
    isCurrentPostUnavailable,
    // Action sets
    likedPostIds,
    repliedPostIds,
    unavailablePostIds,
    // Suggestion state
    suggestions,
    setSuggestions,
    isLoadingSuggestions,
    regeneratingStyle,
    // Processing state
    isProcessing,
    isSkippingAll,
    // Handlers
    handleReaction,
    goBack,
    removeLike,
    loadSuggestions,
    regenerateSuggestion,
    handleReply,
    moveToNext,
    skipAllPosts,
  };
}
