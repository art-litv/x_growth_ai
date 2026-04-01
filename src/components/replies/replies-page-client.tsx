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
  Undo2,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { AlertTriangle } from "lucide-react";
import { useReplyGuy } from "@/components/reply-guy/reply-guy-context";
import { REPLY_STYLE_COLORS } from "@/lib/constants/reply-styles";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { EngageNewPosts } from "./engage-new-posts";
import { ReplyGuyPostBody } from "./reply-guy-post-body";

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

interface RepliesPageClientProps {
  initialQueue: QueuedPost[];
  userTimezone: string;
  twitterCharacterLimit?: number;
  dailyFetchesRemaining: number;
  dailyFetchLimit: number;
}

export function RepliesPageClient({
  initialQueue,
  userTimezone,
  twitterCharacterLimit = 280,
  dailyFetchesRemaining,
  dailyFetchLimit,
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
    if (!currentPost || !selectedReply.trim()) return;

    const twitterUrl = `https://x.com/intent/post?in_reply_to=${currentPost.twitter_post_id}&text=${encodeURIComponent(selectedReply)}`;
    window.open(twitterUrl, "_blank");

    setReplyDialogOpen(false);
    setReplyConfirmDialogOpen(true);
    toast.success("Opening X to post your reply...");
  };

  const confirmReplyDialog = async (confirmed: boolean) => {
    if (!confirmed || !currentPost) {
      setReplyConfirmDialogOpen(false);
      setLikedPostCheckbox(false);
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch("/api/queue/mark-replied", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: currentPost.id,
          twitterPostId: currentPost.twitter_post_id,
          alsoLiked: likedPostCheckbox,
        }),
      });

      if (!response.ok) throw new Error("Failed to persist replied post");

      setRepliedPostIds((prev) => new Set([...prev, currentPost.id]));
      if (likedPostCheckbox) {
        setLikedPostIds((prev) => new Set([...prev, currentPost.id]));
      }
      moveToNext();
      toast.success("Reply recorded");
    } catch (error) {
      toast.error("Reply was confirmed, but queue state was not saved");
      console.error(error);
    } finally {
      setReplyConfirmDialogOpen(false);
      setLikedPostCheckbox(false);
      setSelectedReply("");
      setIsProcessing(false);
    }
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

  if (queue.length === 0) {
    return (
      <div>
        <EngageNewPosts
          dailyFetchesRemaining={dailyFetchesRemaining}
          dailyFetchLimit={dailyFetchLimit}
        />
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
            <span className="text-xs text-muted-foreground">
              {dailyFetchesRemaining}/{dailyFetchLimit} fetches
            </span>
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

                <div className="mb-4">
                  <ReplyGuyPostBody
                    content={currentPost.post_content}
                    media={currentPost.post_media}
                    mediaUrls={currentPost.post_media_urls}
                    tweetId={currentPost.twitter_post_id}
                    isQuoteReply={currentPost.is_quote_reply}
                    textClassName="text-md whitespace-pre-wrap"
                    mediaClassName="rounded-lg max-h-50 w-full object-cover"
                  />
                </div>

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
                  {currentPost.source_type === "author" &&
                    currentPost.source_keyword && (
                      <Badge variant="secondary">
                        {currentPost.source_keyword}
                      </Badge>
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
                      variant="outline"
                      className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                      onClick={() => {
                        window.open(
                          `https://x.com/${currentPost.twitter_author_username}/status/${currentPost.twitter_post_id}`,
                          "_blank",
                        );
                      }}
                    >
                      <Undo2 className="h-5 w-5 md:scale-100 scale-150" />
                      <span className="hidden md:inline">Undo reply</span>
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
                  ) : currentPost && repliedPostIds.has(currentPost.id) ? (
                    <Button
                      size="lg"
                      className="gap-2 md:w-auto md:rounded-md w-14 h-14 md:h-10 rounded-full p-0 md:p-2"
                      onClick={moveToNext}
                      disabled={isProcessing}
                    >
                      <span className="hidden md:inline">Next</span>
                      <ArrowRight className="h-5 w-5 md:scale-100 scale-150" />
                    </Button>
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
                disabled={!selectedReply.trim()}
              >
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
                confirmReplyDialog(false);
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
