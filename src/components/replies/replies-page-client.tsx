"use client";

import { useState } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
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
  expires_at: string;
  reply_suggestions: string[] | null;
  status: string;
}

interface RepliesPageClientProps {
  initialQueue: QueuedPost[];
  replySuggestionsCount: number;
}

export function RepliesPageClient({
  initialQueue,
  replySuggestionsCount,
}: RepliesPageClientProps) {
  const [queue, setQueue] = useState(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [replyDialogOpen, setReplyDialogOpen] = useState(false);
  const [selectedReply, setSelectedReply] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isFetchingPosts, setIsFetchingPosts] = useState(false);

  const currentPost = queue[currentIndex];
  const isNew =
    currentPost?.fetched_at &&
    Date.now() - new Date(currentPost.fetched_at).getTime() < 15 * 60 * 1000;

  const handleReaction = async (reaction: "like" | "dislike") => {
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

      if (!response.ok) throw new Error("Failed to react");

      toast.success(reaction === "like" ? "Post liked!" : "Post skipped");
      moveToNext();
    } catch (error) {
      toast.error("Failed to process reaction");
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const loadSuggestions = async () => {
    if (!currentPost || suggestions.length > 0) return;

    setIsLoadingSuggestions(true);
    try {
      const response = await fetch("/api/queue/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postContent: currentPost.post_content,
          authorUsername: currentPost.twitter_author_username,
          count: replySuggestionsCount,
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

      if (!response.ok) throw new Error("Failed to reply");

      toast.success("Reply posted!");
      setReplyDialogOpen(false);
      setSelectedReply("");
      moveToNext();
    } catch (error) {
      toast.error("Failed to post reply");
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const moveToNext = () => {
    setSuggestions([]);
    if (currentIndex < queue.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      // Remove processed post from queue
      setQueue(queue.filter((_, i) => i !== currentIndex));
      setCurrentIndex(0);
    }
  };

  const openReplyDialog = (suggestion?: string) => {
    setSelectedReply(suggestion || "");
    setReplyDialogOpen(true);
  };

  const fetchNewPosts = async () => {
    setIsFetchingPosts(true);
    try {
      const response = await fetch("/api/queue/fetch", {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to fetch posts");

      const data = await response.json();

      if (data.added > 0) {
        toast.success(`Added ${data.added} posts to queue`);
        // Reload the page to get new posts
        window.location.reload();
      } else {
        toast.info("No new posts found");
      }
    } catch (error) {
      toast.error("Failed to fetch new posts");
      console.error(error);
    } finally {
      setIsFetchingPosts(false);
    }
  };

  if (queue.length === 0) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Post Replies</h1>
            <p className="text-muted-foreground">
              Engage with posts in your feed
            </p>
          </div>
        </div>
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <p className="text-muted-foreground">No posts in queue.</p>
            <Button onClick={fetchNewPosts} disabled={isFetchingPosts}>
              {isFetchingPosts ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Fetching posts...
                </>
              ) : (
                "Fetch New Posts"
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Post Replies</h1>
          <p className="text-muted-foreground">
            {queue.length} posts in queue • {currentIndex + 1} of {queue.length}
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto">
        <Card className="relative">
          {isNew && (
            <div className="absolute top-4 right-4">
              <Badge variant="destructive" className="gap-1">
                <Flame className="h-3 w-3" />
                New
              </Badge>
            </div>
          )}

          <CardContent className="pt-6">
            <div className="flex items-start gap-4 mb-4">
              <Avatar>
                <AvatarImage
                  src={currentPost.twitter_author_avatar_url || undefined}
                />
                <AvatarFallback>
                  {currentPost.twitter_author_username[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">
                    {currentPost.twitter_author_display_name ||
                      currentPost.twitter_author_username}
                  </span>
                  <span className="text-muted-foreground">
                    @{currentPost.twitter_author_username}
                  </span>
                </div>
                {currentPost.fetched_at && (
                  <span className="text-sm text-muted-foreground">
                    {formatDistanceToNow(new Date(currentPost.fetched_at), {
                      addSuffix: true,
                    })}
                  </span>
                )}
              </div>
              <a
                href={`https://twitter.com/${currentPost.twitter_author_username}/status/${currentPost.twitter_post_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>

            <p className="text-lg mb-4 whitespace-pre-wrap">
              {currentPost.post_content}
            </p>

            {currentPost.source_keyword && (
              <Badge variant="outline" className="mb-4">
                #{currentPost.source_keyword}
              </Badge>
            )}

            <div className="flex items-center justify-center gap-4 pt-4 border-t">
              <Button
                size="lg"
                variant="outline"
                className="gap-2 px-8"
                onClick={() => handleReaction("dislike")}
                disabled={isProcessing}
              >
                <ThumbsDown className="h-5 w-5" />
                Skip
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="gap-2 px-8"
                onClick={() => {
                  loadSuggestions();
                  openReplyDialog();
                }}
                disabled={isProcessing}
              >
                <MessageSquare className="h-5 w-5" />
                Reply
              </Button>
              <Button
                size="lg"
                className="gap-2 px-8"
                onClick={() => handleReaction("like")}
                disabled={isProcessing}
              >
                <ThumbsUp className="h-5 w-5" />
                Like
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Reply suggestions */}
        <div className="mt-4 space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            AI Reply Suggestions
          </p>
          {isLoadingSuggestions ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating suggestions...
            </div>
          ) : suggestions.length > 0 ? (
            <div className="space-y-2">
              {suggestions.map((suggestion, i) => (
                <Card
                  key={i}
                  className="cursor-pointer hover:bg-accent transition-colors"
                  onClick={() => openReplyDialog(suggestion)}
                >
                  <CardContent className="py-3">
                    <p className="text-sm">{suggestion}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={loadSuggestions}>
              Generate Suggestions
            </Button>
          )}
        </div>
      </div>

      <Dialog open={replyDialogOpen} onOpenChange={setReplyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Reply to @{currentPost?.twitter_author_username}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              value={selectedReply}
              onChange={(e) => setSelectedReply(e.target.value)}
              placeholder="Write your reply..."
              rows={4}
              maxLength={280}
            />
            <p className="text-xs text-muted-foreground text-right">
              {selectedReply.length}/280
            </p>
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
    </div>
  );
}
