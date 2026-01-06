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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  Send,
  Loader2,
  X,
  Plus,
  ExternalLink,
  Image as ImageIcon,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import type { GeneratedPost } from "@/types/database";

interface Generation {
  id: string;
  category: { name: string };
}

interface GeneratedPostsListProps {
  generation: Generation;
  initialPosts: GeneratedPost[];
  isBlueVerified?: boolean;
}

export function GeneratedPostsList({
  generation,
  initialPosts,
  isBlueVerified = false,
}: GeneratedPostsListProps) {
  const characterLimit = isBlueVerified ? 25000 : 280;
  const [posts, setPosts] = useState(initialPosts);
  const [selectedPost, setSelectedPost] = useState<GeneratedPost | null>(null);
  const [editedContent, setEditedContent] = useState("");
  const [editedTags, setEditedTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [pendingPublishPost, setPendingPublishPost] =
    useState<GeneratedPost | null>(null);
  const [pendingPublishContent, setPendingPublishContent] = useState("");
  const [pendingPublishTags, setPendingPublishTags] = useState<string[]>([]);

  const openEditDialog = (post: GeneratedPost) => {
    setSelectedPost(post);
    setEditedContent(post.content);
    setEditedTags(post.tags || []);
  };

  const openTwitterWithPost = () => {
    if (!selectedPost) return;
    const encodedText = encodeURIComponent(editedContent);
    window.open(
      `https://twitter.com/intent/tweet?text=${encodedText}`,
      "_blank"
    );
  };

  const downloadImage = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      toast.error("Failed to download image");
    }
  };

  const closeDialog = () => {
    setSelectedPost(null);
    setEditedContent("");
    setEditedTags([]);
    setNewTag("");
  };

  const addTag = () => {
    const tag = newTag.toLowerCase().trim();
    if (tag && !editedTags.includes(tag)) {
      setEditedTags([...editedTags, tag]);
    }
    setNewTag("");
  };

  const removeTag = (tag: string) => {
    setEditedTags(editedTags.filter((t) => t !== tag));
  };

  const handlePublish = async () => {
    if (!selectedPost) return;

    setIsPublishing(true);
    try {
      // Open Twitter intent
      const encodedText = encodeURIComponent(editedContent);
      window.open(
        `https://twitter.com/intent/tweet?text=${encodedText}`,
        "_blank"
      );

      // Store pending publish data and open confirmation dialog
      setPendingPublishPost(selectedPost);
      setPendingPublishContent(editedContent);
      setPendingPublishTags(editedTags);
      setPublishConfirmOpen(true);
      closeDialog();
    } catch (error) {
      toast.error("Failed to open Twitter");
      console.error(error);
    } finally {
      setIsPublishing(false);
    }
  };

  const confirmPublish = async (confirmed: boolean) => {
    setPublishConfirmOpen(false);
    if (confirmed && pendingPublishPost) {
      try {
        const response = await fetch(
          `/api/posts/${pendingPublishPost.id}/publish`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: pendingPublishContent,
              tags: pendingPublishTags,
            }),
          }
        );

        if (!response.ok) throw new Error("Failed to publish");

        setPosts(
          posts.map((p) =>
            p.id === pendingPublishPost.id
              ? {
                  ...p,
                  status: "published",
                  content: pendingPublishContent,
                  tags: pendingPublishTags,
                }
              : p
          )
        );

        toast.success("Post marked as published!");
      } catch (error) {
        toast.error("Failed to mark post as published");
        console.error(error);
      }
    }
    setPendingPublishPost(null);
    setPendingPublishContent("");
    setPendingPublishTags([]);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/content">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">{generation.category?.name}</h1>
          <p className="text-muted-foreground">
            {posts.length} generated posts
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {posts.map((post) => (
          <Card
            key={post.id}
            className="cursor-pointer hover:bg-accent transition-colors"
            onClick={() => openEditDialog(post)}
          >
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {post.image_url && (
                    <ImageIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{post.title}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {post.content}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={
                    post.status === "published" ? "default" : "secondary"
                  }
                >
                  {post.status}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog
        open={!!selectedPost}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedPost?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedPost?.image_url && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Generated Image</p>
                <div className="relative rounded-lg overflow-hidden border bg-muted">
                  <img
                    src={selectedPost.image_url}
                    alt="Generated post image"
                    className="w-full h-auto max-h-64 object-contain"
                  />
                  <button
                    onClick={() =>
                      downloadImage(
                        selectedPost.image_url!,
                        `${selectedPost.title.replace(/\s+/g, "-")}.png`
                      )
                    }
                    className="absolute top-2 right-2 bg-background/80 backdrop-blur-sm p-1.5 rounded-md hover:bg-background transition-colors"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Click download button to save, then attach when posting
                </p>
              </div>
            )}
            <div>
              <Textarea
                value={editedContent}
                onChange={(e) => setEditedContent(e.target.value)}
                rows={6}
                className="resize-none"
                maxLength={characterLimit}
              />
              <p className="text-xs text-muted-foreground mt-1 text-right">
                {editedContent.length}/{characterLimit.toLocaleString()}
              </p>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Tags</p>
              <div className="flex flex-wrap gap-2 mb-2">
                {editedTags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                    <button onClick={() => removeTag(tag)} className="ml-1">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Add tag..."
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.preventDefault(), addTag())
                  }
                />
                <Button variant="outline" size="icon" onClick={addTag}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={closeDialog}>
                Close
              </Button>
              <Button variant="outline" onClick={openTwitterWithPost}>
                <ExternalLink className="h-4 w-4 mr-2" />
                Open Twitter
              </Button>
              <Button
                onClick={handlePublish}
                disabled={isPublishing || selectedPost?.status === "published"}
              >
                {isPublishing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                {selectedPost?.status === "published" ? "Published" : "Publish"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={publishConfirmOpen} onOpenChange={setPublishConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you publish the post?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Please confirm if you published the post on Twitter.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => confirmPublish(false)}>
              No, keep as draft
            </Button>
            <Button onClick={() => confirmPublish(true)}>
              Yes, I published it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
