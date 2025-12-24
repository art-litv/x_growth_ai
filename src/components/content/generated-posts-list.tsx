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
import { ArrowLeft, Send, Loader2, X, Plus } from "lucide-react";
import { toast } from "sonner";

interface Post {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: string;
}

interface Generation {
  id: string;
  category: { name: string };
}

interface GeneratedPostsListProps {
  generation: Generation;
  initialPosts: Post[];
}

export function GeneratedPostsList({
  generation,
  initialPosts,
}: GeneratedPostsListProps) {
  const [posts, setPosts] = useState(initialPosts);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [editedContent, setEditedContent] = useState("");
  const [editedTags, setEditedTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);

  const openEditDialog = (post: Post) => {
    setSelectedPost(post);
    setEditedContent(post.content);
    setEditedTags(post.tags || []);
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
      const response = await fetch(`/api/posts/${selectedPost.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: editedContent,
          tags: editedTags,
        }),
      });

      if (!response.ok) throw new Error("Failed to publish");

      const data = await response.json();

      // Open intent URL in new tab
      if (data.intentUrl) {
        window.open(data.intentUrl, "_blank");
      }

      setPosts(
        posts.map((p) =>
          p.id === selectedPost.id
            ? {
                ...p,
                status: "published",
                content: editedContent,
                tags: editedTags,
              }
            : p
        )
      );

      toast.success("Opening Twitter to publish...");
      closeDialog();
    } catch (error) {
      toast.error("Failed to publish post");
      console.error(error);
    } finally {
      setIsPublishing(false);
    }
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
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{post.title}</p>
                  <p className="text-sm text-muted-foreground truncate">
                    {post.content}
                  </p>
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
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedPost?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Textarea
                value={editedContent}
                onChange={(e) => setEditedContent(e.target.value)}
                rows={6}
                className="resize-none"
                maxLength={280}
              />
              <p className="text-xs text-muted-foreground mt-1 text-right">
                {editedContent.length}/280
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
    </div>
  );
}
