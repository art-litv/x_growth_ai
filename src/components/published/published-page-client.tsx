"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Eye,
  Heart,
  MessageCircle,
  ExternalLink,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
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
  const [expandedPosts, setExpandedPosts] = useState<Set<string>>(new Set());
  const [markingAsAnswered, setMarkingAsAnswered] = useState<string | null>(
    null
  );

  const togglePostExpanded = (postId: string) => {
    setExpandedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const getRepliesForPost = (postId: string) => {
    return replies.filter((reply) => reply.post_id === postId);
  };

  const getUnansweredCount = (postId: string) => {
    return getRepliesForPost(postId).filter((r) => !r.is_answered).length;
  };

  const handleMarkAsAnswered = async (replyId: string) => {
    setMarkingAsAnswered(replyId);
    try {
      const response = await fetch("/api/replies/mark-answered", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyId }),
      });

      if (!response.ok) {
        throw new Error("Failed to mark as answered");
      }

      setReplies((prev) =>
        prev.map((r) => (r.id === replyId ? { ...r, is_answered: true } : r))
      );
      toast.success("Marked as answered");
    } catch (error) {
      console.error("Error marking reply as answered:", error);
      toast.error("Failed to mark as answered");
    } finally {
      setMarkingAsAnswered(null);
    }
  };

  const formatMetric = (value: number | null) => {
    if (value === null || value === undefined) return "-";
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toString();
  };

  const totalUnansweredReplies = replies.filter((r) => !r.is_answered).length;

  return (
    <div className="p-6 space-y-6">
      <PageTitle
        title="Published Posts"
        description="View your published posts, their performance metrics, and respond to comments"
        infoTooltip="Track engagement on your published posts and respond to replies from your audience"
      />

      {totalUnansweredReplies > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
          <p className="text-amber-800 dark:text-amber-200 font-medium">
            You have {totalUnansweredReplies} unanswered{" "}
            {totalUnansweredReplies === 1 ? "reply" : "replies"} on your posts
          </p>
        </div>
      )}

      {posts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground text-center">
              No published posts yet. Mark posts as published in Content posting
              to see them here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const postReplies = getRepliesForPost(post.id);
            const unansweredCount = getUnansweredCount(post.id);
            const isExpanded = expandedPosts.has(post.id);

            return (
              <Card key={post.id} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                          {post.content}
                        </p>
                        {post.published_at && (
                          <p className="text-xs text-muted-foreground mt-2">
                            Published{" "}
                            {formatDistanceToNow(new Date(post.published_at), {
                              addSuffix: true,
                            })}{" "}
                            ({format(new Date(post.published_at), "MMM d, yyyy")})
                          </p>
                        )}
                      </div>
                      {post.twitter_post_id && (
                        <a
                          href={`https://twitter.com/i/status/${post.twitter_post_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0"
                        >
                          <Button variant="ghost" size="icon">
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-4 pt-2 border-t">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Eye className="h-4 w-4" />
                        <span className="text-sm">
                          {formatMetric(post.views_count)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Heart className="h-4 w-4" />
                        <span className="text-sm">
                          {formatMetric(post.likes_count)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MessageCircle className="h-4 w-4" />
                        <span className="text-sm">
                          {formatMetric(post.replies_count)}
                        </span>
                      </div>

                      {postReplies.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto"
                          onClick={() => togglePostExpanded(post.id)}
                        >
                          {unansweredCount > 0 && (
                            <Badge
                              variant="destructive"
                              className="mr-2 h-5 px-1.5"
                            >
                              {unansweredCount}
                            </Badge>
                          )}
                          {postReplies.length}{" "}
                          {postReplies.length === 1 ? "reply" : "replies"}
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 ml-1" />
                          ) : (
                            <ChevronDown className="h-4 w-4 ml-1" />
                          )}
                        </Button>
                      )}
                    </div>

                    {isExpanded && postReplies.length > 0 && (
                      <div className="space-y-3 pt-3 border-t">
                        {postReplies.map((reply) => (
                          <div
                            key={reply.id}
                            className={cn(
                              "flex gap-3 p-3 rounded-lg",
                              reply.is_answered
                                ? "bg-muted/50"
                                : "bg-amber-50 dark:bg-amber-950/20"
                            )}
                          >
                            <Avatar className="h-8 w-8 shrink-0">
                              <AvatarImage
                                src={reply.twitter_author_avatar_url || ""}
                                alt={reply.twitter_author_username}
                              />
                              <AvatarFallback>
                                {reply.twitter_author_username
                                  .charAt(0)
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm">
                                  {reply.twitter_author_display_name ||
                                    reply.twitter_author_username}
                                </span>
                                <a
                                  href={`https://twitter.com/${reply.twitter_author_username}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-muted-foreground hover:underline"
                                >
                                  @{reply.twitter_author_username}
                                </a>
                                {reply.reply_created_at && (
                                  <span className="text-xs text-muted-foreground">
                                    {formatDistanceToNow(
                                      new Date(reply.reply_created_at),
                                      { addSuffix: true }
                                    )}
                                  </span>
                                )}
                                {reply.is_answered && (
                                  <Badge
                                    variant="secondary"
                                    className="text-xs"
                                  >
                                    Answered
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm mt-1 whitespace-pre-wrap break-words">
                                {reply.reply_content}
                              </p>
                              <div className="flex items-center gap-2 mt-2">
                                <a
                                  href={`https://twitter.com/i/status/${reply.twitter_reply_id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs"
                                  >
                                    <ExternalLink className="h-3 w-3 mr-1" />
                                    Reply on X
                                  </Button>
                                </a>
                                {!reply.is_answered && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                      handleMarkAsAnswered(reply.id)
                                    }
                                    disabled={markingAsAnswered === reply.id}
                                  >
                                    <Check className="h-3 w-3 mr-1" />
                                    {markingAsAnswered === reply.id
                                      ? "Marking..."
                                      : "Mark as answered"}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
