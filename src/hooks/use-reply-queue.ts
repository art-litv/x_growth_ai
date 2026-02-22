"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useReplyGuy } from "@/components/reply-guy/reply-guy-context";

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

interface UseReplyQueueProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  activeHoursStart: number;
  activeHoursEnd: number;
  twitterCharacterLimit?: number;
  forceRefreshAllowed: boolean;
  forceRefreshRemaining: number;
  forceRefreshLimit: number;
  mobileMode?: boolean;
}

export function useReplyQueue({
  initialQueue,
  userTimezone,
  activeHoursStart,
  activeHoursEnd,
  forceRefreshAllowed,
  forceRefreshRemaining: initialForceRefreshRemaining,
  forceRefreshLimit,
  mobileMode = false,
}: UseReplyQueueProps) {
  const { decrementQueueCount, setQueueCount } = useReplyGuy();
  const router = useRouter();

  const [queue, setQueue] = useState(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggestions, setSuggestions] = useState<
    { style: string; reply: string }[]
  >([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [timeUntilNextFetch, setTimeUntilNextFetch] = useState("");
  const [isWithinActiveHours, setIsWithinActiveHours] = useState(true);
  const [nextActiveTime, setNextActiveTime] = useState("");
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshesRemaining, setRefreshesRemaining] = useState(
    initialForceRefreshRemaining,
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

  const currentPost = queue[currentIndex];

  const moveToNext = useCallback(() => {
    setSuggestions([]);

    setLastRemovedPost(queue[currentIndex]);

    const newQueue = queue.filter((_, i) => i !== currentIndex);
    setQueue(newQueue);
    decrementQueueCount();

    if (newQueue.length === 0) {
      setCurrentIndex(0);
      setCanGoBack(false);
    } else if (currentIndex >= newQueue.length) {
      setCurrentIndex(newQueue.length - 1);
      setCanGoBack(true);
    } else {
      setCanGoBack(true);
    }
  }, [queue, currentIndex, decrementQueueCount]);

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
      if (!currentPost || !replyText.trim() || isProcessing) return false;

      setIsProcessing(true);
      try {
        const response = await fetch("/api/queue/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postId: currentPost.id,
            twitterPostId: currentPost.twitter_post_id,
            reply: replyText,
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          if (
            response.status === 403 ||
            data.error?.includes("deleted") ||
            data.error?.includes("not visible")
          ) {
            setUnavailablePostIds((prev) => new Set(prev).add(currentPost.id));
            toast.error("This post is no longer available on X");
            return false;
          }
          throw new Error(data.error || "Failed to reply");
        }

        setRepliedPostIds((prev) => new Set([...prev, currentPost.id]));
        toast.success("Reply posted!");

        // In mobile mode, sheet controls advancement. In desktop mode, auto-advance if also liked.
        if (!mobileMode && likedPostIds.has(currentPost.id)) {
          moveToNext();
        }
        return true;
      } catch (error) {
        toast.error("Failed to post reply");
        console.error(error);
        return false;
      } finally {
        setIsProcessing(false);
      }
    },
    [currentPost, isProcessing, mobileMode, likedPostIds, moveToNext],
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

  const handleForceRefresh = useCallback(async () => {
    if (isRefreshing || refreshesRemaining <= 0) return;

    setIsRefreshing(true);
    try {
      const response = await fetch("/api/queue/force-refresh", {
        method: "POST",
      });

      if (response.status === 403) {
        toast.error("Upgrade your plan for manual refresh");
        return;
      }

      if (response.status === 429) {
        const data = await response.json();
        toast.error(
          `Daily limit reached. Resets at ${data.resetsAt ? new Date(data.resetsAt).toLocaleTimeString() : "midnight"}`,
        );
        setRefreshesRemaining(0);
        return;
      }

      if (!response.ok) throw new Error("Failed to refresh");

      const data = await response.json();
      setRefreshesRemaining(data.remaining);

      if (data.postsAdded > 0) {
        toast.success(`Found ${data.postsAdded} new posts!`);
        router.refresh();
      } else {
        toast.info("No new posts found right now");
      }
    } catch (error) {
      toast.error("Failed to refresh posts");
      console.error(error);
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, refreshesRemaining, router]);

  // Calculate time until next fetch and check active hours
  useEffect(() => {
    const updateTimes = () => {
      const now = new Date();
      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: userTimezone }),
      );
      const currentHour = userTime.getHours();

      const withinActive =
        currentHour >= activeHoursStart && currentHour < activeHoursEnd;
      setIsWithinActiveHours(withinActive);

      const nextHour = new Date(userTime);
      nextHour.setMinutes(0, 0, 0);
      nextHour.setHours(nextHour.getHours() + 1);

      if (withinActive) {
        const msUntilNext = nextHour.getTime() - userTime.getTime();
        const minutesLeft = Math.ceil(msUntilNext / 60000);
        setTimeUntilNextFetch(
          `${minutesLeft} minute${minutesLeft !== 1 ? "s" : ""}`,
        );
        setNextActiveTime("");
      } else {
        const nextActiveHour = activeHoursStart;
        let daysToAdd = 0;

        if (currentHour >= activeHoursEnd) {
          daysToAdd = 1;
        }

        const nextActive = new Date(userTime);
        nextActive.setDate(nextActive.getDate() + daysToAdd);
        nextActive.setHours(nextActiveHour, 0, 0, 0);

        const msUntilActive = nextActive.getTime() - userTime.getTime();
        const hoursLeft = Math.floor(msUntilActive / 3600000);
        const minutesLeft = Math.ceil((msUntilActive % 3600000) / 60000);

        if (hoursLeft > 0) {
          setNextActiveTime(`${hoursLeft}h ${minutesLeft}m`);
        } else {
          setNextActiveTime(
            `${minutesLeft} minute${minutesLeft !== 1 ? "s" : ""}`,
          );
        }
        setTimeUntilNextFetch("");
      }
    };

    updateTimes();
    const interval = setInterval(updateTimes, 60000);
    return () => clearInterval(interval);
  }, [userTimezone, activeHoursStart, activeHoursEnd]);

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
    isRefreshing,
    refreshesRemaining,
    forceRefreshAllowed,
    forceRefreshLimit,
    // Time state
    timeUntilNextFetch,
    isWithinActiveHours,
    nextActiveTime,
    activeHoursStart,
    activeHoursEnd,
    // Handlers
    handleReaction,
    goBack,
    removeLike,
    loadSuggestions,
    regenerateSuggestion,
    handleReply,
    moveToNext,
    skipAllPosts,
    handleForceRefresh,
  };
}
