"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Loader2,
  Flame,
  ExternalLink,
  ChevronLeft,
  HeartOff,
  Users,
  Trash2,
  Check,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { Clock, AlertCircle, AlertTriangle } from "lucide-react";
import { useReplyGuy } from "@/components/reply-guy/reply-guy-context";
import { REPLY_STYLE_COLORS } from "@/lib/constants/reply-styles";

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

interface RepliesPageClientProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  activeHoursStart: number;
  activeHoursEnd: number;
  twitterCharacterLimit?: number;
  forceRefreshAllowed: boolean;
  forceRefreshRemaining: number;
  forceRefreshLimit: number;
}

export function RepliesPageClient({
  initialQueue,
  userTimezone,
  activeHoursStart,
  activeHoursEnd,
  twitterCharacterLimit = 280,
  forceRefreshAllowed,
  forceRefreshRemaining: initialForceRefreshRemaining,
  forceRefreshLimit,
}: RepliesPageClientProps) {
  const { decrementQueueCount, setQueueCount } = useReplyGuy();
  const [queue, setQueue] = useState(initialQueue);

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
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [replyDialogOpen, setReplyDialogOpen] = useState(false);
  const [selectedReply, setSelectedReply] = useState("");
  const [suggestions, setSuggestions] = useState<
    { style: string; reply: string }[]
  >([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [timeUntilNextFetch, setTimeUntilNextFetch] = useState("");
  const [isWithinActiveHours, setIsWithinActiveHours] = useState(true);
  const [nextActiveTime, setNextActiveTime] = useState("");
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [pendingReaction, setPendingReaction] = useState<
    "like" | "dislike" | null
  >(null);
  const [replyConfirmDialogOpen, setReplyConfirmDialogOpen] = useState(false);
  const [likedPostCheckbox, setLikedPostCheckbox] = useState(false);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [canGoBack, setCanGoBack] = useState(false);
  const [lastRemovedPost, setLastRemovedPost] = useState<QueuedPost | null>(
    null,
  );
  const [isSkippingAll, setIsSkippingAll] = useState(false);
  const [skipAllDialogOpen, setSkipAllDialogOpen] = useState(false);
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
  const router = useRouter();

  const currentPost = queue[currentIndex];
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

  const handleReaction = async (reaction: "like" | "dislike" | "skip") => {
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
        // Check if post is unavailable on X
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
        // Only move to next if also replied
        if (repliedPostIds.has(currentPost.id)) {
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
  };

  const confirmReaction = async (confirmed: boolean) => {
    setConfirmDialogOpen(false);
    setPendingReaction(null);
  };

  const goBack = () => {
    if (canGoBack && lastRemovedPost) {
      setSuggestions([]);
      setReplyConfirmDialogOpen(false);
      setLikedPostCheckbox(false);
      // Re-insert the last removed post at the beginning
      setQueue([lastRemovedPost, ...queue]);
      setCurrentIndex(0);
      setLastRemovedPost(null);
      setCanGoBack(false);
    }
  };

  const removeLike = async () => {
    if (!currentPost) return;

    try {
      // Unlike via Twitter API and rollback activity in database
      await fetch("/api/queue/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: currentPost.id,
          twitterPostId: currentPost.twitter_post_id,
          reaction: "unlike",
        }),
      });

      // Remove from liked set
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
  };

  const loadSuggestions = async (force = false) => {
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
  };

  const regenerateSuggestion = async (styleName: string) => {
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
  };

  const handleReply = async () => {
    if (!currentPost || !selectedReply.trim() || isProcessing) return;

    setIsProcessing(true);
    try {
      const response = await fetch("/api/queue/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: currentPost.id,
          twitterPostId: currentPost.twitter_post_id,
          reply: selectedReply,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        // Check if post is unavailable on X (403 from Twitter API)
        if (
          response.status === 403 ||
          data.error?.includes("deleted") ||
          data.error?.includes("not visible")
        ) {
          setUnavailablePostIds((prev) => new Set(prev).add(currentPost.id));
          setReplyDialogOpen(false);
          toast.error("This post is no longer available on X");
          return;
        }
        throw new Error(data.error || "Failed to reply");
      }

      // Reply posted via Twitter API
      setRepliedPostIds((prev) => new Set([...prev, currentPost.id]));
      setReplyDialogOpen(false);
      setSelectedReply("");
      toast.success("Reply posted!");
      // Only move to next if also liked
      if (likedPostIds.has(currentPost.id)) {
        moveToNext();
      }
    } catch (error) {
      toast.error("Failed to post reply");
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const confirmReplyDialog = async (confirmed: boolean) => {
    setReplyConfirmDialogOpen(false);
    setLikedPostCheckbox(false);
  };

  const moveToNext = () => {
    setSuggestions([]);
    setReplyConfirmDialogOpen(false);
    setLikedPostCheckbox(false);

    // Store current post before removing for back functionality
    setLastRemovedPost(currentPost);

    // Always remove current post from queue when moving to next
    const newQueue = queue.filter((_, i) => i !== currentIndex);
    setQueue(newQueue);
    decrementQueueCount();

    // If there are more posts, stay at same index (which now shows next post)
    // If we were at the end, go to previous valid index
    if (newQueue.length === 0) {
      setCurrentIndex(0);
      setCanGoBack(false);
    } else if (currentIndex >= newQueue.length) {
      setCurrentIndex(newQueue.length - 1);
      setCanGoBack(true);
    } else {
      setCanGoBack(true);
    }
  };

  const openReplyDialog = (suggestion?: string) => {
    setSelectedReply(suggestion || "");
    setReplyDialogOpen(true);
  };

  // Calculate time until next fetch and check active hours
  useEffect(() => {
    const updateTimes = () => {
      const now = new Date();

      // Get current hour in user's timezone
      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: userTimezone }),
      );
      const currentHour = userTime.getHours();

      // Check if within active hours
      const withinActive =
        currentHour >= activeHoursStart && currentHour < activeHoursEnd;
      setIsWithinActiveHours(withinActive);

      // Calculate next fetch time
      const nextHour = new Date(userTime);
      nextHour.setMinutes(0, 0, 0);
      nextHour.setHours(nextHour.getHours() + 1);

      if (withinActive) {
        // Time until next hour
        const msUntilNext = nextHour.getTime() - userTime.getTime();
        const minutesLeft = Math.ceil(msUntilNext / 60000);
        setTimeUntilNextFetch(
          `${minutesLeft} minute${minutesLeft !== 1 ? "s" : ""}`,
        );
        setNextActiveTime("");
      } else {
        // Calculate when next active period starts
        const nextActiveHour = activeHoursStart;
        let daysToAdd = 0;

        if (currentHour >= activeHoursEnd) {
          // After active hours today, next is tomorrow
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
    const interval = setInterval(updateTimes, 60000); // Update every minute
    return () => clearInterval(interval);
  }, [userTimezone, activeHoursStart, activeHoursEnd]);

  const skipAllPosts = async () => {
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
  };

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

  if (queue.length === 0) {
    return (
      <div>
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <p className="text-muted-foreground">No posts in queue.</p>
            <p className="text-sm text-muted-foreground">
              Posts from your followed accounts and keywords are automatically
              added every hour during your active hours.
            </p>

            {forceRefreshAllowed && (
              <div className="space-y-2">
                <Button
                  onClick={handleForceRefresh}
                  disabled={isRefreshing || refreshesRemaining <= 0}
                  className="gap-2"
                >
                  {isRefreshing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {isRefreshing ? "Fetching..." : "Fetch New Posts"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {refreshesRemaining} of {forceRefreshLimit} refreshes
                  remaining today
                </p>
              </div>
            )}

            {isWithinActiveHours ? (
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span>
                  Next scan in{" "}
                  <strong className="text-foreground">
                    {timeUntilNextFetch}
                  </strong>
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-sm text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>
                    Outside active hours ({activeHoursStart}:00 -{" "}
                    {activeHoursEnd}:00)
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  <span>
                    Next scan in{" "}
                    <strong className="text-foreground">
                      {nextActiveTime}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between pb-2">
          <p className="text-sm text-muted-foreground">
            {queue.length} posts in queue • {currentIndex + 1} of {queue.length}
          </p>
          <div className="flex items-center gap-2">
            {forceRefreshAllowed && (
              <Button
                variant="ghost"
                size="sm"
                className="gap-2"
                onClick={handleForceRefresh}
                disabled={isRefreshing || refreshesRemaining <= 0}
                title={`${refreshesRemaining} of ${forceRefreshLimit} refreshes remaining today`}
              >
                {isRefreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Refresh
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => setSkipAllDialogOpen(true)}
              disabled={isSkippingAll}
            >
              {isSkippingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Skip All
            </Button>
          </div>
        </div>
        <Card className="relative">
          {isCurrentPostUnavailable ? (
            <CardContent className="py-12 text-center space-y-4">
              <AlertTriangle className="h-12 w-12 mx-auto text-amber-500" />
              <div className="space-y-2">
                <p className="font-medium text-lg">Post No Longer Available</p>
                <p className="text-sm text-muted-foreground">
                  This post has been deleted or is no longer accessible on X.
                </p>
              </div>
              <Button
                onClick={() => handleReaction("skip")}
                disabled={isProcessing}
                className="mt-4"
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Skip Post
              </Button>
            </CardContent>
          ) : (
            <>
              {isNew && (
                <div className="absolute top-4 right-4">
                  <Badge className="gap-1 bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                    <Flame className="h-3 w-3 fill-red-600 dark:fill-red-400" />
                    New
                  </Badge>
                </div>
              )}

              <CardContent>
                <div className="flex items-start gap-4 mb-4 md:text-md text-sm">
                  <Avatar>
                    <AvatarImage
                      src={currentPost.twitter_author_avatar_url || undefined}
                    />
                    <AvatarFallback>
                      {currentPost.twitter_author_username[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex md:items-center items-start md:gap-2 md:flex-row flex-col">
                      <span className="font-semibold">
                        {currentPost.twitter_author_display_name ||
                          currentPost.twitter_author_username}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                          @{currentPost.twitter_author_username}
                        </span>
                        <a
                          href={`https://twitter.com/${currentPost.twitter_author_username}/status/${currentPost.twitter_post_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-foreground pl-1"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </div>
                    </div>
                    {currentPost.twitter_created_at && (
                      <span className="block text-sm text-muted-foreground md:mt-0 mt-1">
                        {formatDistanceToNow(
                          new Date(currentPost.twitter_created_at),
                          {
                            addSuffix: true,
                          },
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-md mb-4 whitespace-pre-wrap">
                  {currentPost.post_content
                    .replace(/https?:\/\/t\.co\/\S+/g, "")
                    .trim()
                    .split(/(#\w+)/g)
                    .map((part, i) =>
                      part.startsWith("#") ? (
                        <span key={i} className="text-primary">
                          {part}
                        </span>
                      ) : (
                        part
                      ),
                    )}
                </p>

                {currentPost.post_media_urls &&
                  currentPost.post_media_urls.length > 0 && (
                    <div className="grid gap-2 mb-4">
                      {currentPost.post_media_urls.map((url, index) => (
                        <img
                          key={index}
                          src={url}
                          alt={`Post media ${index + 1}`}
                          className="rounded-lg max-h-50 w-full object-cover"
                        />
                      ))}
                    </div>
                  )}

                <div className="flex flex-col gap-2 mb-4">
                  <div className="flex items-center gap-3">
                    {currentPost.twitter_author_follower_count !== null &&
                      currentPost.twitter_author_follower_count !== undefined &&
                      currentPost.twitter_author_follower_count > 0 && (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Users className="h-4 w-4" />
                          <span className="text-sm">
                            {currentPost.twitter_author_follower_count.toLocaleString()}{" "}
                            followers
                          </span>
                        </div>
                      )}
                  </div>
                  {currentPost.source_type === "community" &&
                    currentPost.source_keyword && (
                      <Badge variant="secondary">
                        {currentPost.source_keyword}
                      </Badge>
                    )}
                  {currentPost.source_type === "author" && (
                    <Badge variant="secondary">You follow</Badge>
                  )}
                  {(currentPost.source_type === "topic" ||
                    currentPost.source_type === "keyword") &&
                    currentPost.source_keyword && (
                      <div className="flex flex-wrap gap-2">
                        {currentPost.source_keyword
                          .split(/ OR |, /)
                          .map((keyword, idx) => (
                            <Badge key={idx} variant="outline">
                              #{keyword.replace("#", "")}
                            </Badge>
                          ))}
                      </div>
                    )}
                </div>

                <div className="flex items-center justify-center gap-3 pt-4 border-t flex-wrap">
                  {canGoBack && lastRemovedPost && (
                    <Button
                      size="lg"
                      variant="ghost"
                      className="gap-2 md:w-auto md:rounded-md w-10 h-10 rounded-full p-0 md:p-2"
                      onClick={goBack}
                      disabled={isProcessing}
                    >
                      <ChevronLeft className="h-5 w-5" />
                      <span className="hidden md:inline">Back</span>
                    </Button>
                  )}
                  <Button
                    size="lg"
                    variant="outline"
                    className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                    onClick={() => handleReaction("skip")}
                    disabled={isProcessing}
                  >
                    <ThumbsDown className="h-5 w-5 md:scale-100 scale-150" />
                    <span className="hidden md:inline">Skip</span>
                  </Button>
                  {currentPost && repliedPostIds.has(currentPost.id) ? (
                    <Button
                      size="lg"
                      variant="secondary"
                      className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                      disabled
                    >
                      <Check className="h-5 w-5 md:scale-100 scale-150" />
                      <span className="hidden md:inline">Replied</span>
                    </Button>
                  ) : (
                    <Button
                      size="lg"
                      variant="outline"
                      className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                      onClick={() => {
                        loadSuggestions();
                        openReplyDialog();
                      }}
                      disabled={isProcessing}
                    >
                      <MessageSquare className="h-5 w-5 md:scale-100 scale-150" />
                      <span className="hidden md:inline">Reply</span>
                    </Button>
                  )}
                  {isCurrentPostLiked ? (
                    <>
                      <Button
                        size="lg"
                        variant="destructive"
                        className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                        onClick={removeLike}
                        disabled={isProcessing}
                      >
                        <HeartOff className="h-5 w-5 md:scale-100 scale-150" />
                        <span className="hidden md:inline">Remove Like</span>
                      </Button>
                      <Button
                        size="lg"
                        className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                        onClick={moveToNext}
                        disabled={isProcessing}
                      >
                        <span className="hidden md:inline">Next</span>
                        <ArrowRight className="h-5 w-5 md:scale-100 scale-150" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="lg"
                      className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                      onClick={() => handleReaction("like")}
                      disabled={isProcessing}
                    >
                      <ThumbsUp className="h-5 w-5 md:scale-100 scale-150" />
                      <span className="hidden md:inline">Like</span>
                    </Button>
                  )}
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>

      <Dialog open={replyDialogOpen} onOpenChange={setReplyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Reply to @{currentPost?.twitter_author_username}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Textarea
              value={selectedReply}
              onChange={(e) => setSelectedReply(e.target.value)}
              placeholder="Write your reply..."
              rows={4}
              maxLength={twitterCharacterLimit}
            />
            <p className="text-xs text-muted-foreground text-right">
              {selectedReply.length}/{twitterCharacterLimit}
            </p>
            {isLoadingSuggestions ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating AI suggestions...
              </div>
            ) : suggestions.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  AI Suggested Replies
                </p>
                {suggestions.map((suggestion, i) => {
                  const colorClass =
                    REPLY_STYLE_COLORS[suggestion.style] || "";
                  const isRegenerating =
                    regeneratingStyle === suggestion.style;
                  return (
                    <Card
                      key={i}
                      className="cursor-pointer hover:bg-accent transition-colors py-0"
                      onClick={() => setSelectedReply(suggestion.reply)}
                    >
                      <CardContent className="p-3 flex gap-3 items-start">
                        <p className="text-sm flex-1">{suggestion.reply}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          <Badge
                            className={`text-xs border-0 ${colorClass}`}
                          >
                            {suggestion.style}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              regenerateSuggestion(suggestion.style);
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
                onClick={() => loadSuggestions()}
                className="w-full"
              >
                Generate AI Suggestions
              </Button>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setReplyDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleReply}
                disabled={isProcessing || !selectedReply.trim()}
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Reply
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you like the post?</DialogTitle>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmReaction(false)}>
              No
            </Button>
            <Button onClick={() => confirmReaction(true)}>
              Yes, I liked it
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={skipAllDialogOpen} onOpenChange={setSkipAllDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Skip all posts?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            This will skip all {queue.length} posts in your queue. This action
            cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setSkipAllDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setSkipAllDialogOpen(false);
                skipAllPosts();
              }}
            >
              Skip All
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={replyConfirmDialogOpen}
        onOpenChange={setReplyConfirmDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you add the reply?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Please confirm if you posted the reply on Twitter.
          </p>
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="likedPost"
              checked={likedPostCheckbox}
              onChange={(e) => setLikedPostCheckbox(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <label htmlFor="likedPost" className="text-sm">
              I also liked the post
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setReplyConfirmDialogOpen(false);
                setLikedPostCheckbox(false);
              }}
            >
              No, I didn&apos;t reply
            </Button>
            <Button onClick={() => confirmReplyDialog(true)}>
              Yes, I replied
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
