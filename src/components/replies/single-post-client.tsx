"use client";

import { useState } from "react";
import Link from "next/link";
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
  ArrowLeft,
  Clock,
  Users,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { REPLY_STYLE_COLORS } from "@/lib/constants/reply-styles";
import { formatDistanceToNow } from "date-fns";
import { useRouter } from "next/navigation";
import type { ReplyGuyMediaItem } from "@/lib/twitter/post-media";
import { ReplyGuyPostBody } from "./reply-guy-post-body";

interface Post {
  id: string;
  twitter_post_id: string;
  twitter_author_username: string;
  twitter_author_display_name: string | null;
  twitter_author_avatar_url: string | null;
  twitter_author_follower_count: number | null;
  post_content: string;
  post_media: ReplyGuyMediaItem[] | null;
  post_media_urls: string[] | null;
  twitter_created_at: string | null;
  expires_at: string;
  status: string;
  source_type: string | null;
  is_quote_reply?: boolean | null;
}

interface SinglePostClientProps {
  post: Post;
  isExpired: boolean;
  twitterCharacterLimit?: number;
}

export function SinglePostClient({
  post,
  isExpired,
  twitterCharacterLimit = 280,
}: SinglePostClientProps) {
  const router = useRouter();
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
  const [isLiked, setIsLiked] = useState(false);
  const [regeneratingStyle, setRegeneratingStyle] = useState<string | null>(
    null,
  );

  const isNew =
    post.twitter_created_at &&
    new Date().getTime() - new Date(post.twitter_created_at).getTime() <
      60 * 60 * 1000;

  const handleReaction = async (reaction: "like" | "dislike") => {
    if (isExpired || isProcessing) return;

    setIsProcessing(true);
    try {
      const response = await fetch("/api/queue/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: post.id,
          twitterPostId: post.twitter_post_id,
          reaction,
        }),
      });

      if (!response.ok) throw new Error("Failed to react");

      // Action performed via Twitter API
      if (reaction === "like") {
        setIsLiked(true);
        toast.success("Post liked!");
      } else {
        toast.success("Post skipped!");
        router.push("/replies");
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

  const loadSuggestions = async (force = false) => {
    if (!force && suggestions.length > 0) return;

    setIsLoadingSuggestions(true);
    try {
      const response = await fetch("/api/queue/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postContent: post.post_content,
          authorUsername: post.twitter_author_username,
          imageUrls: post.post_media_urls || [],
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
    if (regeneratingStyle) return;

    setRegeneratingStyle(styleName);
    try {
      const response = await fetch("/api/queue/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postContent: post.post_content,
          authorUsername: post.twitter_author_username,
          imageUrls: post.post_media_urls || [],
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
    if (!selectedReply.trim() || isExpired) return;

    const twitterUrl = `https://x.com/intent/post?in_reply_to=${post.twitter_post_id}&text=${encodeURIComponent(selectedReply)}`;
    window.open(twitterUrl, "_blank");

    setReplyDialogOpen(false);
    setReplyConfirmDialogOpen(true);
    toast.success("Opening X to post your reply...");
  };

  const confirmReplyDialog = async (confirmed: boolean) => {
    if (!confirmed) {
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
          postId: post.id,
          twitterPostId: post.twitter_post_id,
          alsoLiked: likedPostCheckbox,
        }),
      });

      if (!response.ok) throw new Error("Failed to persist replied post");

      if (likedPostCheckbox) {
        setIsLiked(true);
      }
      toast.success("Reply recorded");
      router.push("/replies");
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

  if (isExpired) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-4 mb-6">
          <Link href="/replies">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">Post Expired</h1>
        </div>
        <Card className="max-w-2xl mx-auto">
          <CardContent className="py-12 text-center">
            <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium">Reply time expired</p>
            <p className="text-muted-foreground">
              This post is no longer available for engagement.
            </p>
            <Link href="/replies">
              <Button className="mt-4">Back to Queue</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/replies">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Reply to Post</h1>
          <p className="text-muted-foreground">
            Engage with this post from your queue
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto">
        <Card className="relative">
          {isNew && (
            <div className="absolute top-4 right-4">
              <Badge className="gap-1 bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                <Flame className="h-3 w-3 fill-red-600 dark:fill-red-400" />
                New
              </Badge>
            </div>
          )}

          <CardContent className="pt-6">
            <div className="flex items-start gap-4 mb-4">
              <Avatar>
                <AvatarImage
                  src={post.twitter_author_avatar_url || undefined}
                />
                <AvatarFallback>
                  {post.twitter_author_username[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">
                    {post.twitter_author_display_name ||
                      post.twitter_author_username}
                  </span>
                  <span className="text-muted-foreground">
                    @{post.twitter_author_username}
                  </span>
                  <a
                    href={`https://twitter.com/${post.twitter_author_username}/status/${post.twitter_post_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground pl-1"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
                {post.twitter_created_at && (
                  <span className="text-sm text-muted-foreground">
                    {formatDistanceToNow(new Date(post.twitter_created_at), {
                      addSuffix: true,
                    })}
                  </span>
                )}
              </div>
            </div>

            <div className="mb-4">
              <ReplyGuyPostBody
                content={post.post_content}
                media={post.post_media}
                mediaUrls={post.post_media_urls}
                tweetId={post.twitter_post_id}
                isQuoteReply={post.is_quote_reply}
                textClassName="text-md whitespace-pre-wrap"
                mediaClassName="rounded-lg max-h-50 w-full object-cover"
              />
            </div>

            <div className="flex flex-col gap-2 mb-4">
              <div className="flex items-center gap-3">
                {post.source_type === "follower" && (
                  <Badge variant="secondary">Following</Badge>
                )}
                {post.twitter_author_follower_count !== null &&
                  post.twitter_author_follower_count !== undefined &&
                  post.twitter_author_follower_count > 0 && (
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Users className="h-4 w-4" />
                      <span className="text-sm">
                        {post.twitter_author_follower_count.toLocaleString()}{" "}
                        followers
                      </span>
                    </div>
                  )}
              </div>
            </div>

            <div className="flex items-center justify-center gap-4 pt-4 border-t">
              <Button
                size="lg"
                variant="outline"
                className="gap-2"
                onClick={() => handleReaction("dislike")}
                disabled={isProcessing}
              >
                <ThumbsDown className="h-5 w-5" />
                Skip
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="gap-2"
                onClick={() => {
                  loadSuggestions();
                  setReplyDialogOpen(true);
                }}
                disabled={isProcessing}
              >
                <MessageSquare className="h-5 w-5" />
                Reply
              </Button>
              {isLiked ? (
                <Button
                  size="lg"
                  variant="secondary"
                  className="gap-2"
                  disabled
                >
                  <ThumbsUp className="h-5 w-5" />
                  Liked
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="gap-2"
                  onClick={() => handleReaction("like")}
                  disabled={isProcessing}
                >
                  <ThumbsUp className="h-5 w-5" />
                  Like
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Reply Dialog */}
      <Dialog open={replyDialogOpen} onOpenChange={setReplyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reply to @{post.twitter_author_username}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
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

      {/* Like Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingReaction === "like"
                ? "Did you like the post?"
                : "Skip this post?"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            {pendingReaction === "like"
              ? "Please confirm if you liked the post on Twitter."
              : "This post will be marked as skipped."}
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmReaction(false)}>
              Cancel
            </Button>
            <Button onClick={() => confirmReaction(true)}>
              {pendingReaction === "like" ? "Yes, I liked it" : "Yes, skip it"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reply Confirmation Dialog */}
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
