"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  RefreshCw,
  ImagePlus,
  Calendar,
  Trash2,
  Sparkles,
  Download,
  Image,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";

interface ScheduledPost {
  id: string;
  title: string;
  content: string;
  categoryId: string;
  categoryName: string;
  categoryColor?: string | null;
  imageUrl?: string | null;
  scheduledDate: Date;
  status: "generating" | "generated" | "published";
}

interface PostEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: ScheduledPost | null;
  onSave: (post: ScheduledPost) => void;
  onRegenerate: (post: ScheduledPost) => Promise<void>;
  onGenerateImage: (post: ScheduledPost) => Promise<void>;
  onDelete: (post: ScheduledPost) => void;
}

export function PostEditDialog({
  open,
  onOpenChange,
  post,
  onSave,
  onRegenerate,
  onGenerateImage,
  onDelete,
}: PostEditDialogProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  useEffect(() => {
    if (post) {
      setTitle(post.title);
      setContent(post.content);
    }
  }, [post]);

  if (!post) return null;

  const handleSave = () => {
    onSave({
      ...post,
      title,
      content,
    });
    onOpenChange(false);
  };

  const handleRegenerate = async () => {
    setIsRegenerating(true);
    try {
      await onRegenerate(post);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleGenerateImage = async () => {
    setIsGeneratingImage(true);
    try {
      await onGenerateImage(post);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const isGenerating = post.status === "generating";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-2xl"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Edit Post</DialogTitle>
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" />
            {format(post.scheduledDate, "EEEE, MMMM d, yyyy")}
          </span>
        </DialogHeader>

        <div className="space-y-4">
          {/* Category */}
          <div className="space-y-2">
            <Label>Category</Label>
            <div className="flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-sm text-muted-foreground">
              {post.categoryColor && (
                <div
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: post.categoryColor }}
                />
              )}
              <span>{post.categoryName}</span>
            </div>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="post-title">Title</Label>
            <Input
              id="post-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title..."
              disabled={isGenerating}
            />
          </div>

          {/* Content */}
          <div className="space-y-2">
            <Label htmlFor="post-content">Content</Label>
            <Textarea
              id="post-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post content..."
              rows={8}
              disabled={isGenerating}
              className="resize-none max-h-[240px] overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground text-right">
              {content.length} / 280 characters
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  onDelete(post);
                  onOpenChange(false);
                }}
              >
                <Trash2 className="h-4 w-4" />
                Delete Post
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {post.imageUrl && (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setImageDialogOpen(true)}
                  title="View generated image"
                >
                  <Image className="h-4 w-4" />
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={
                      isRegenerating || isGeneratingImage || isGenerating
                    }
                  >
                    {isRegenerating || isGeneratingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={handleRegenerate}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Regenerate
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleGenerateImage}>
                    <ImagePlus className="h-4 w-4 mr-2" />
                    Generate Image
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button onClick={handleSave} disabled={isGenerating}>
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>

      {/* Image Preview Dialog */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden">
          <div className="relative">
            <div className="absolute top-4 right-4 z-10 flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setImageDialogOpen(false);
                  handleGenerateImage();
                }}
                disabled={isGeneratingImage}
              >
                {isGeneratingImage ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1" />
                )}
                Regenerate
              </Button>
              <a
                href={post.imageUrl || ""}
                download={`post-image-${post.id}.png`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button size="sm" variant="secondary">
                  <Download className="h-4 w-4 mr-1" />
                  Download
                </Button>
              </a>
            </div>
            {post.imageUrl && (
              <img
                src={post.imageUrl}
                alt="Generated post image"
                className="w-full h-auto"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
