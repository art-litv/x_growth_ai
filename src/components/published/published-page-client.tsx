"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Heart,
  MessageCircle,
  ExternalLink,
  Check,
  Sparkles,
  Loader2,
  ThumbsUp,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { PageTitle } from "@/components/ui/page-title";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface PublishedPost {
  id: string;
  content: string;
  title: string;
  twitter_post_id: string | null;
  published_at: string | null;
  likes_count: number | null;
  views_count: number | null;
  replies_count: number | null;
}

interface PostReply {
  id: string;
  post_id: string;
  twitter_reply_id: string;
  twitter_author_username: string;
  twitter_author_display_name: string | null;
  twitter_author_avatar_url: string | null;
  reply_content: string;
  reply_created_at: string | null;
  is_answered: boolean;
}

interface PublishedPageClientProps {
  initialPosts: PublishedPost[];
  initialReplies: PostReply[];
}

export function PublishedPageClient({
  initialPosts,
  initialReplies,
}: PublishedPageClientProps) {
  const [posts] = useState(initialPosts);
  const [replies, setReplies] = useState(initialReplies);
  const [selectedReply, setSelectedReply] = useState<PostReply | null>(null);
  const [aiReplies, setAiReplies] = useState<string[]>([]);
  const [loadingAiReplies, setLoadingAiReplies] = useState(false);
  const [likingReply, setLikingReply] = useState<string | null>(null);

  const getPostForReply = (postId: string) => {
    return posts.find((p) => p.id === postId);
  };

  const handleOpenReplyDialog = async (reply: PostReply) => {
    setSelectedReply(reply);
    setAiReplies([]);
    setLoadingAiReplies(true);

    try {
      const post = getPostForReply(reply.post_id);
      const response = await fetch("/api/replies/generate-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replyContent: reply.reply_content,
          originalPostContent: post?.content || "",
          authorUsername: reply.twitter_author_username,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setAiReplies(data.suggestions || []);
      }
    } catch (error) {
      console.error("Failed to generate AI replies:", error);
    } finally {
      setLoadingAiReplies(false);
    }
  };

  const handleSelectReply = (replyText: string) => {
    if (!selectedReply) return;

    const encodedText = encodeURIComponent(
      `@${selectedReply.twitter_author_username} ${replyText}`,
    );
    const twitterUrl = `https://twitter.com/intent/tweet?in_reply_to=${selectedReply.twitter_reply_id}&text=${encodedText}`;
    window.open(twitterUrl, "_blank");

    handleMarkAsAnswered(selectedReply.id);
    setSelectedReply(null);
  };

  const handleMarkAsAnswered = async (replyId: string) => {
    try {
      const response = await fetch("/api/replies/mark-answered", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyId }),
      });

      if (response.ok) {
        setReplies((prev) =>
          prev.map((r) => (r.id === replyId ? { ...r, is_answered: true } : r)),
        );
      }
    } catch (error) {
      console.error("Error marking reply as answered:", error);
    }
  };

  const handleLikeReply = async (reply: PostReply) => {
    setLikingReply(reply.id);
    try {
      const response = await fetch("/api/replies/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetId: reply.twitter_reply_id }),
      });

      if (response.ok) {
        toast.success("Liked on Twitter!");
      } else {
        const twitterUrl = `https://twitter.com/i/status/${reply.twitter_reply_id}`;
        window.open(twitterUrl, "_blank");
        toast.info("Opened tweet to like manually");
      }
    } catch {
      const twitterUrl = `https://twitter.com/i/status/${reply.twitter_reply_id}`;
      window.open(twitterUrl, "_blank");
    } finally {
      setLikingReply(null);
    }
  };

  const unansweredReplies = replies.filter((r) => !r.is_answered);
  const answeredReplies = replies.filter((r) => r.is_answered);

  return (
    <div className="p-6 space-y-6 max-w-3xl mx-auto">
      <PageTitle
        title="Replies"
        description="Respond to comments on your posts with AI-assisted replies"
        infoTooltip="Click on any reply to see AI-generated response suggestions"
      />

      {replies.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
              <MessageCircle className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="text-muted-foreground text-center">
              No replies yet. When people reply to your posts, they&apos;ll
              appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {unansweredReplies.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500 hover:bg-amber-500 text-white">
                  {unansweredReplies.length} new
                </Badge>
                <span className="text-sm font-medium text-muted-foreground">
                  Waiting for your response
                </span>
              </div>

              {unansweredReplies.map((reply) => {
                const post = getPostForReply(reply.post_id);
                return (
                  <Card
                    key={reply.id}
                    className="overflow-hidden hover:shadow-md transition-all cursor-pointer border-amber-500/20 bg-amber-500/5"
                    onClick={() => handleOpenReplyDialog(reply)}
                  >
                    <CardContent className="p-4">
                      <div className="text-xs text-muted-foreground mb-3">
                        Replied to your post{" "}
                        <span className="font-medium text-foreground">
                          &ldquo;{post?.title || "Untitled"}&rdquo;
                        </span>
                      </div>

                      <div className="flex gap-3">
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarImage
                            src={reply.twitter_author_avatar_url || ""}
                            alt={reply.twitter_author_username}
                          />
                          <AvatarFallback className="bg-linear-to-br from-blue-500 to-purple-500 text-white text-sm">
                            {reply.twitter_author_username
                              .charAt(0)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">
                              {reply.twitter_author_display_name ||
                                reply.twitter_author_username}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              @{reply.twitter_author_username}
                            </span>
                            <span className="text-muted-foreground">·</span>
                            {reply.reply_created_at && (
                              <span className="text-xs text-muted-foreground">
                                {formatDistanceToNow(
                                  new Date(reply.reply_created_at),
                                  { addSuffix: true },
                                )}
                              </span>
                            )}
                          </div>
                          <p className="text-sm mt-1.5 leading-relaxed whitespace-pre-wrap break-words">
                            {reply.reply_content}
                          </p>

                          <div className="flex items-center gap-2 mt-3">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs rounded-lg hover:bg-rose-500/10 hover:text-rose-500"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleLikeReply(reply);
                              }}
                              disabled={likingReply === reply.id}
                            >
                              {likingReply === reply.id ? (
                                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              ) : (
                                <Heart className="h-3.5 w-3.5 mr-1.5" />
                              )}
                              Like
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs rounded-lg"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenReplyDialog(reply);
                              }}
                            >
                              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                              Reply with AI
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {answeredReplies.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="h-3 w-3 mr-1" />
                  {answeredReplies.length} answered
                </Badge>
              </div>

              {answeredReplies.map((reply) => {
                const post = getPostForReply(reply.post_id);
                return (
                  <Card
                    key={reply.id}
                    className="overflow-hidden opacity-60 hover:opacity-100 transition-opacity"
                  >
                    <CardContent className="p-4">
                      <div className="text-xs text-muted-foreground mb-3">
                        Replied to your post{" "}
                        <span className="font-medium text-foreground">
                          &ldquo;{post?.title || "Untitled"}&rdquo;
                        </span>
                      </div>

                      <div className="flex gap-3">
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarImage
                            src={reply.twitter_author_avatar_url || ""}
                            alt={reply.twitter_author_username}
                          />
                          <AvatarFallback className="bg-muted text-sm">
                            {reply.twitter_author_username
                              .charAt(0)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">
                              {reply.twitter_author_display_name ||
                                reply.twitter_author_username}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              @{reply.twitter_author_username}
                            </span>
                            {reply.reply_created_at && (
                              <>
                                <span className="text-muted-foreground">·</span>
                                <span className="text-xs text-muted-foreground">
                                  {formatDistanceToNow(
                                    new Date(reply.reply_created_at),
                                    { addSuffix: true },
                                  )}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-sm mt-1.5 leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">
                            {reply.reply_content}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={!!selectedReply}
        onOpenChange={(open) => !open && setSelectedReply(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Reply to @{selectedReply?.twitter_author_username}
            </DialogTitle>
          </DialogHeader>

          {selectedReply && (
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-3">
                <p className="text-sm">{selectedReply.reply_content}</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="h-4 w-4 text-primary" />
                  AI-Generated Replies
                </div>

                {loadingAiReplies ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : aiReplies.length > 0 ? (
                  <div className="space-y-2">
                    {aiReplies.map((suggestion, index) => (
                      <button
                        key={index}
                        onClick={() => handleSelectReply(suggestion)}
                        className={cn(
                          "w-full text-left p-3 rounded-lg border transition-all",
                          "hover:border-primary hover:bg-primary/5",
                        )}
                      >
                        <p className="text-sm">{suggestion}</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground py-4 text-center">
                    Could not generate suggestions. You can reply manually.
                  </div>
                )}

                <div className="pt-2 flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      const twitterUrl = `https://twitter.com/intent/tweet?in_reply_to=${selectedReply.twitter_reply_id}`;
                      window.open(twitterUrl, "_blank");
                      handleMarkAsAnswered(selectedReply.id);
                      setSelectedReply(null);
                    }}
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Write Custom Reply
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      handleMarkAsAnswered(selectedReply.id);
                      setSelectedReply(null);
                    }}
                  >
                    <ThumbsUp className="h-4 w-4 mr-2" />
                    Skip
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
