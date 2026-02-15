"use client";

import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Heart,
  HeartOff,
  MessageCircle,
  Check,
  Sparkles,
  Loader2,
  ArrowRight,
  Send,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useReplyGuy } from "./reply-guy-context";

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
  is_answered: boolean | null;
  is_liked?: boolean | null;
  liked_at?: string | null;
}

interface MyRepliesClientProps {
  initialPosts: PublishedPost[];
  initialReplies: PostReply[];
  twitterCharacterLimit?: number;
}

export function MyRepliesClient({
  initialPosts,
  initialReplies,
  twitterCharacterLimit = 280,
}: MyRepliesClientProps) {
  const { decrementUnansweredCount, setUnansweredCount } = useReplyGuy();
  const [posts] = useState(initialPosts);
  const [replies, setReplies] = useState(initialReplies);

  // Sync unanswered count with actual data on mount
  useEffect(() => {
    const unansweredCount = initialReplies.filter((r) => !r.is_answered).length;
    setUnansweredCount(unansweredCount);
  }, [initialReplies, setUnansweredCount]);
  const [selectedReply, setSelectedReply] = useState<PostReply | null>(null);
  const [aiReplies, setAiReplies] = useState<string[]>([]);
  const [loadingAiReplies, setLoadingAiReplies] = useState(false);
  const [replyText, setReplyText] = useState("");

  // Like flow state
  const [pendingLikeReply, setPendingLikeReply] = useState<PostReply | null>(
    null,
  );
  const [likeConfirmDialogOpen, setLikeConfirmDialogOpen] = useState(false);
  const [unlikeConfirmDialogOpen, setUnlikeConfirmDialogOpen] = useState(false);

  // Reply flow state
  const [replyConfirmDialogOpen, setReplyConfirmDialogOpen] = useState(false);
  const [pendingReplyId, setPendingReplyId] = useState<string | null>(null);

  const getPostForReply = (postId: string) => {
    return posts.find((p) => p.id === postId);
  };

  const handleOpenReplyDialog = async (reply: PostReply) => {
    setSelectedReply(reply);
    setAiReplies([]);
    setReplyText("");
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

  const handleSelectAiReply = (suggestion: string) => {
    setReplyText(suggestion);
  };

  const handleSendReply = async () => {
    if (!selectedReply || !replyText.trim()) return;

    const replyId = selectedReply.id;
    const tweetId = selectedReply.twitter_reply_id;
    const fullReplyText = `@${selectedReply.twitter_author_username} ${replyText}`;

    setSelectedReply(null);

    try {
      // Post reply via Twitter API
      const twitterResponse = await fetch("/api/twitter/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetId, text: fullReplyText }),
      });

      if (!twitterResponse.ok) {
        const error = await twitterResponse.json();
        throw new Error(error.error || "Failed to post reply");
      }

      // Mark as answered in our database
      const response = await fetch("/api/replies/mark-answered", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyId }),
      });

      if (response.ok) {
        setReplies((prev) =>
          prev.map((r) => (r.id === replyId ? { ...r, is_answered: true } : r)),
        );
        decrementUnansweredCount();
        toast.success("Reply posted successfully!");
      }
    } catch (error) {
      console.error("Error posting reply:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to post reply",
      );
    }
    setReplyText("");
  };

  const confirmReplySent = async (confirmed: boolean) => {
    setReplyConfirmDialogOpen(false);
    if (confirmed && pendingReplyId) {
      try {
        const response = await fetch("/api/replies/mark-answered", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ replyId: pendingReplyId }),
        });

        if (response.ok) {
          setReplies((prev) =>
            prev.map((r) =>
              r.id === pendingReplyId ? { ...r, is_answered: true } : r,
            ),
          );
          decrementUnansweredCount();
          toast.success("Reply marked as answered!");
        }
      } catch (error) {
        console.error("Error marking reply as answered:", error);
      }
    }
    setPendingReplyId(null);
    setReplyText("");
  };

  const handleSkipReply = async (replyId: string) => {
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
        decrementUnansweredCount();
        toast.success("Skipped");
      }
    } catch (error) {
      console.error("Error skipping reply:", error);
    }
    setSelectedReply(null);
  };

  // Like flow - directly likes via Twitter API
  const handleLikeReply = async (reply: PostReply) => {
    try {
      // Like via Twitter API
      const twitterResponse = await fetch("/api/twitter/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetId: reply.twitter_reply_id }),
      });

      if (!twitterResponse.ok) {
        const error = await twitterResponse.json();
        throw new Error(error.error || "Failed to like tweet");
      }

      // Record like in our database
      const response = await fetch("/api/replies/toggle-like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyId: reply.id, isLiked: true }),
      });

      if (response.ok) {
        setReplies((prev) =>
          prev.map((r) =>
            r.id === reply.id
              ? { ...r, is_liked: true, liked_at: new Date().toISOString() }
              : r,
          ),
        );
        toast.success("Liked!");
      }
    } catch (error) {
      console.error("Error liking tweet:", error);
      toast.error(error instanceof Error ? error.message : "Failed to like");
    }
  };

  const confirmLike = async (confirmed: boolean) => {
    setLikeConfirmDialogOpen(false);
    if (confirmed && pendingLikeReply) {
      try {
        const response = await fetch("/api/replies/toggle-like", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            replyId: pendingLikeReply.id,
            isLiked: true,
          }),
        });

        if (response.ok) {
          setReplies((prev) =>
            prev.map((r) =>
              r.id === pendingLikeReply.id
                ? { ...r, is_liked: true, liked_at: new Date().toISOString() }
                : r,
            ),
          );
          toast.success("Like recorded!");
        }
      } catch (error) {
        console.error("Error recording like:", error);
      }
    }
    setPendingLikeReply(null);
  };

  // Unlike flow - directly unlikes via Twitter API
  const handleUnlikeReply = async (reply: PostReply) => {
    try {
      // Unlike via Twitter API
      const twitterResponse = await fetch("/api/twitter/unlike", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetId: reply.twitter_reply_id }),
      });

      if (!twitterResponse.ok) {
        const error = await twitterResponse.json();
        throw new Error(error.error || "Failed to unlike tweet");
      }

      // Record unlike in our database
      const response = await fetch("/api/replies/toggle-like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyId: reply.id, isLiked: false }),
      });

      if (response.ok) {
        setReplies((prev) =>
          prev.map((r) =>
            r.id === reply.id ? { ...r, is_liked: false, liked_at: null } : r,
          ),
        );
        toast.success("Unliked!");
      }
    } catch (error) {
      console.error("Error unliking tweet:", error);
      toast.error(error instanceof Error ? error.message : "Failed to unlike");
    }
  };

  const confirmUnlike = async (confirmed: boolean) => {
    setUnlikeConfirmDialogOpen(false);
    if (confirmed && pendingLikeReply) {
      try {
        const response = await fetch("/api/replies/toggle-like", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            replyId: pendingLikeReply.id,
            isLiked: false,
          }),
        });

        if (response.ok) {
          setReplies((prev) =>
            prev.map((r) =>
              r.id === pendingLikeReply.id
                ? { ...r, is_liked: false, liked_at: null }
                : r,
            ),
          );
          toast.success("Unlike recorded!");
        }
      } catch (error) {
        console.error("Error recording unlike:", error);
      }
    }
    setPendingLikeReply(null);
  };

  const unansweredReplies = replies.filter((r) => !r.is_answered);
  const answeredReplies = replies.filter((r) => r.is_answered);

  // Group replies by post
  const groupByPost = (replyList: PostReply[]) => {
    const grouped = new Map<string, PostReply[]>();
    for (const reply of replyList) {
      const existing = grouped.get(reply.post_id) || [];
      existing.push(reply);
      grouped.set(reply.post_id, existing);
    }
    return grouped;
  };

  const unansweredByPost = groupByPost(unansweredReplies);
  const answeredByPost = groupByPost(answeredReplies);

  const renderReplyCard = (
    reply: PostReply,
    options: { showActions: boolean; muted: boolean },
  ) => (
    <div key={reply.id} className="flex gap-3">
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarImage
          src={reply.twitter_author_avatar_url || ""}
          alt={reply.twitter_author_username}
        />
        <AvatarFallback
          className={cn(
            "text-xs",
            options.muted
              ? "bg-muted"
              : "bg-linear-to-br from-blue-500 to-purple-500 text-white",
          )}
        >
          {reply.twitter_author_username.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm">
            {reply.twitter_author_display_name || reply.twitter_author_username}
          </span>
          <span className="text-xs text-muted-foreground">
            @{reply.twitter_author_username}
          </span>
          {reply.reply_created_at && (
            <>
              <span className="text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(reply.reply_created_at), {
                  addSuffix: true,
                })}
              </span>
            </>
          )}
        </div>
        <p
          className={cn(
            "text-sm mt-1 leading-relaxed whitespace-pre-wrap break-words",
            options.muted && "text-muted-foreground",
          )}
        >
          {reply.reply_content}
        </p>

        {options.showActions && (
          <div className="flex items-center gap-2 mt-2">
            {reply.is_liked ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs rounded-lg text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUnlikeReply(reply);
                }}
              >
                <HeartOff className="h-3.5 w-3.5 mr-1.5" />
                Unlike
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs rounded-lg hover:bg-rose-500/10 hover:text-rose-500"
                onClick={(e) => {
                  e.stopPropagation();
                  handleLikeReply(reply);
                }}
              >
                <Heart className="h-3.5 w-3.5 mr-1.5" />
                Like
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs rounded-lg"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenReplyDialog(reply);
              }}
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Reply with AI
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs rounded-lg"
              onClick={(e) => {
                e.stopPropagation();
                handleSkipReply(reply.id);
              }}
            >
              <ArrowRight className="h-3.5 w-3.5 mr-1.5" />
              Skip
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-500 hover:bg-amber-500 text-white">
                {unansweredReplies.length} new
              </Badge>
              <span className="text-sm font-medium text-muted-foreground">
                Waiting for your response
              </span>
            </div>

            {unansweredReplies.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-10">
                  <Check className="h-5 w-5 text-emerald-500 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    All caught up!
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
                {Array.from(unansweredByPost.entries()).map(
                  ([postId, postReplies]) => {
                    const post = getPostForReply(postId);
                    return (
                      <Card
                        key={postId}
                        className="overflow-hidden hover:shadow-md transition-all border-amber-500/20 bg-amber-500/5"
                      >
                        <CardContent className="px-4">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                            <span>
                              {postReplies.length}{" "}
                              {postReplies.length === 1
                                ? "reply"
                                : "replies"}{" "}
                              on
                            </span>
                            <span className="font-medium text-foreground truncate">
                              &ldquo;{post?.title || "Untitled"}&rdquo;
                            </span>
                          </div>

                          <div className="space-y-3 divide-y divide-amber-500/10">
                            {postReplies.map((reply, i) => (
                              <div
                                key={reply.id}
                                className={i > 0 ? "pt-3" : ""}
                              >
                                {renderReplyCard(reply, {
                                  showActions: true,
                                  muted: false,
                                })}
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  },
                )}
              </div>
            )}
          </div>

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

            {answeredReplies.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-10">
                  <MessageCircle className="h-5 w-5 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    No answered replies yet
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
                {Array.from(answeredByPost.entries()).map(
                  ([postId, postReplies]) => {
                    const post = getPostForReply(postId);
                    return (
                      <Card
                        key={postId}
                        className="overflow-hidden opacity-60 hover:opacity-100 transition-opacity"
                      >
                        <CardContent className="px-4">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                            <span>
                              {postReplies.length}{" "}
                              {postReplies.length === 1
                                ? "reply"
                                : "replies"}{" "}
                              on
                            </span>
                            <span className="font-medium text-foreground truncate">
                              &ldquo;{post?.title || "Untitled"}&rdquo;
                            </span>
                          </div>

                          <div className="space-y-3 divide-y divide-border">
                            {postReplies.map((reply, i) => (
                              <div
                                key={reply.id}
                                className={i > 0 ? "pt-3" : ""}
                              >
                                {renderReplyCard(reply, {
                                  showActions: false,
                                  muted: true,
                                })}
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  },
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reply Dialog */}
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

              <div className="space-y-3">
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
                        onClick={() => handleSelectAiReply(suggestion)}
                        className={cn(
                          "w-full text-left p-3 rounded-lg border transition-all",
                          "hover:border-primary hover:bg-primary/5",
                          replyText === suggestion &&
                            "border-primary bg-primary/5",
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

                <div className="space-y-2">
                  <label className="text-sm font-medium">Your Reply</label>
                  <Textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write your reply..."
                    rows={3}
                    maxLength={twitterCharacterLimit}
                  />
                  <p className="text-xs text-muted-foreground text-right">
                    {replyText.length}/{twitterCharacterLimit}
                  </p>
                </div>

                <Button
                  className="w-full"
                  onClick={handleSendReply}
                  disabled={!replyText.trim()}
                >
                  <Send className="h-4 w-4 mr-2" />
                  Send Reply
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Like Confirm Dialog */}
      <Dialog
        open={likeConfirmDialogOpen}
        onOpenChange={setLikeConfirmDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you like the post?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Please confirm if you liked the post on Twitter/X.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmLike(false)}>
              No
            </Button>
            <Button onClick={() => confirmLike(true)}>Yes, I liked it</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Unlike Confirm Dialog */}
      <Dialog
        open={unlikeConfirmDialogOpen}
        onOpenChange={setUnlikeConfirmDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you unlike the post?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Please confirm if you unliked the post on Twitter/X.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmUnlike(false)}>
              No
            </Button>
            <Button onClick={() => confirmUnlike(true)}>
              Yes, I unliked it
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reply Confirm Dialog */}
      <Dialog
        open={replyConfirmDialogOpen}
        onOpenChange={setReplyConfirmDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you send the reply?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Please confirm if you sent the reply on Twitter/X.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmReplySent(false)}>
              No
            </Button>
            <Button onClick={() => confirmReplySent(true)}>
              Yes, I sent it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
