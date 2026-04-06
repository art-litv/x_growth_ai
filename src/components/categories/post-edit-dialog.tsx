"use client";

import { useState, useEffect, useRef, useCallback } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Loader2,
  RefreshCw,
  ImagePlus,
  Calendar,
  Trash2,
  Sparkles,
  Download,
  Image,
  Check,
  Pencil,
  Upload,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getClientOrganizationContext } from "@/lib/organization/client";
import {
  MAX_POST_AI_IMAGE_GENERATIONS,
  MAX_POST_AI_EDITS,
  MAX_POST_CONTENT_REGENERATIONS,
  POST_AI_EDIT_LIMIT_MESSAGE,
  POST_AI_IMAGE_LIMIT_MESSAGE,
  POST_CONTENT_REGEN_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";

interface ScheduledPost {
  id: string;
  title: string;
  content: string;
  categoryId: string;
  categoryName: string;
  categoryColor?: string | null;
  imageUrl?: string | null;
  imageSource?: "ai" | "user" | null;
  scheduledDate: Date;
  status: "generating" | "generated" | "published" | "failed";
  voiceStyleId?: string | null;
  authorUsername?: string | null;
  autopostingEnabled?: boolean | null;
  contentRegenerationCount?: number;
  aiImageGenerationCount?: number;
  aiEditCount?: number;
}

interface PostEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: ScheduledPost | null;
  allPosts: ScheduledPost[];
  schedulingTimeGap: number;
  characterLimit: number;
  onSave: (post: ScheduledPost) => void;
  onRegenerate: (post: ScheduledPost) => Promise<void>;
  onGenerateImage: (
    post: ScheduledPost,
    customPrompt?: string,
  ) => Promise<void>;
  onRemoveImage: (post: ScheduledPost) => Promise<void>;
  onAttachImage: (post: ScheduledPost, file: File) => Promise<void>;
  onDelete: (post: ScheduledPost) => void;
  onPublish: (post: ScheduledPost) => Promise<void>;
}

export function PostEditDialog({
  open,
  onOpenChange,
  post,
  allPosts,
  schedulingTimeGap,
  characterLimit,
  onSave,
  onRegenerate,
  onGenerateImage,
  onRemoveImage,
  onAttachImage,
  onDelete,
  onPublish,
}: PostEditDialogProps) {
  const supabase = createClient();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [originalTime, setOriginalTime] = useState("10:00");
  const [timeError, setTimeError] = useState<string | null>(null);
  const [timeWarning, setTimeWarning] = useState<string | null>(null);
  const [warningConfirmed, setWarningConfirmed] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [aiEditDialogOpen, setAiEditDialogOpen] = useState(false);
  const [aiEditInstruction, setAiEditInstruction] = useState("");
  const [isAiEditing, setIsAiEditing] = useState(false);
  const [aiEditCount, setAiEditCount] = useState(0);
  const [contentEditDialogOpen, setContentEditDialogOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [attachImage, setAttachImage] = useState(true);
  const [autopostingEnabled, setAutopostingEnabled] = useState<boolean | null>(
    null,
  );
  const [globalAutoposting, setGlobalAutoposting] = useState(false);
  const [regenerateConfirmOpen, setRegenerateConfirmOpen] = useState(false);
  const [imageSourceDialogOpen, setImageSourceDialogOpen] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("");
  const [showImagePromptInput, setShowImagePromptInput] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const publishingRef = useRef(false);

  useEffect(() => {
    if (post) {
      const time = format(post.scheduledDate, "HH:mm");
      setTitle(post.title);
      setContent(post.content);
      setScheduledTime(time);
      setOriginalTime(time);
      setTimeError(null);
      setTimeWarning(null);
      setWarningConfirmed(false);
      setIsRegenerating(false);
      setIsGeneratingImage(false);
      setAiEditCount(post.aiEditCount ?? 0);
      // Per-post setting: use post's value if set, otherwise fall back to global default
      setAutopostingEnabled(post.autopostingEnabled ?? null);
    }
  }, [post]);

  // Load global autoposting setting
  useEffect(() => {
    const loadGlobalSetting = async () => {
      const context = await getClientOrganizationContext();

      const { data } = await supabase
        .from("user_settings")
        .select("autoposting_enabled")
        .eq("user_id", context.accountUserId)
        .single();

      if (data) {
        setGlobalAutoposting(data.autoposting_enabled || false);
      }
    };

    if (open) {
      loadGlobalSetting();
    }
  }, [open, supabase]);

  // Check for time conflicts when time changes
  const checkTimeConflict = (time: string): string | null => {
    if (!post) return null;

    const [hours, minutes] = time.split(":").map(Number);
    const newScheduledDate = new Date(post.scheduledDate);
    newScheduledDate.setHours(hours, minutes, 0, 0);

    // Check if any other post on the same day has the same time
    const conflict = allPosts.find((p) => {
      if (p.id === post.id) return false; // Skip current post

      // Check if same day
      const sameDay =
        p.scheduledDate.getFullYear() === newScheduledDate.getFullYear() &&
        p.scheduledDate.getMonth() === newScheduledDate.getMonth() &&
        p.scheduledDate.getDate() === newScheduledDate.getDate();

      if (!sameDay) return false;

      // Check if same time (hour and minute)
      return (
        p.scheduledDate.getHours() === hours &&
        p.scheduledDate.getMinutes() === minutes
      );
    });

    return conflict ? `Time conflicts with "${conflict.title}"` : null;
  };

  // Check if time gap is less than configured gap from closest post on same day
  const checkTimeGapWarning = (time: string): string | null => {
    if (!post) return null;

    const [hours, minutes] = time.split(":").map(Number);
    const newTimeMinutes = hours * 60 + minutes;

    const postsOnSameDay = allPosts.filter((p) => {
      if (p.id === post.id) return false;
      const pDate =
        p.scheduledDate instanceof Date
          ? p.scheduledDate
          : new Date(p.scheduledDate);
      return (
        pDate.getFullYear() === post.scheduledDate.getFullYear() &&
        pDate.getMonth() === post.scheduledDate.getMonth() &&
        pDate.getDate() === post.scheduledDate.getDate()
      );
    });

    // Find closest post that comes BEFORE the new time
    let closestPost: ScheduledPost | null = null;
    let smallestGap = Infinity;

    for (const p of postsOnSameDay) {
      const pDate =
        p.scheduledDate instanceof Date
          ? p.scheduledDate
          : new Date(p.scheduledDate);
      const pTimeMinutes = pDate.getHours() * 60 + pDate.getMinutes();

      // Only consider posts that come BEFORE the new time
      if (pTimeMinutes < newTimeMinutes) {
        const gap = newTimeMinutes - pTimeMinutes;
        if (gap < smallestGap) {
          smallestGap = gap;
          closestPost = p;
        }
      }
    }

    // Check if gap is less than configured scheduling gap
    if (closestPost && smallestGap < schedulingTimeGap) {
      return `This time is ${smallestGap} minutes from the previous post, which is shorter than your configured ${schedulingTimeGap}-minute gap.`;
    }

    return null;
  };

  const handleTimeChange = (newTime: string) => {
    setScheduledTime(newTime);
    setTimeError(checkTimeConflict(newTime));
    // Only show warning if time changed from original
    if (newTime !== originalTime) {
      setTimeWarning(checkTimeGapWarning(newTime));
    } else {
      setTimeWarning(null);
    }
    setWarningConfirmed(false);
  };

  const handleSave = () => {
    if (!post) return;
    // Check for time conflict before saving
    const conflict = checkTimeConflict(scheduledTime);
    if (conflict) {
      setTimeError(conflict);
      return;
    }

    // Check for time gap warning - only if time was changed from original
    if (scheduledTime !== originalTime) {
      const warning = checkTimeGapWarning(scheduledTime);
      if (warning && !warningConfirmed) {
        setTimeWarning(warning);
        return;
      }
    }

    // Parse the new time and update the scheduled date
    const [hours, minutes] = scheduledTime.split(":").map(Number);
    const newScheduledDate = new Date(post.scheduledDate);
    newScheduledDate.setHours(hours, minutes, 0, 0);

    onSave({
      ...post,
      title,
      content,
      scheduledDate: newScheduledDate,
      autopostingEnabled,
    });
    onOpenChange(false);
  };

  const handleRegenerate = async () => {
    if (!post) return;
    if (hasReachedContentRegenLimit) {
      toast.error(POST_CONTENT_REGEN_LIMIT_MESSAGE);
      return;
    }
    setIsRegenerating(true);
    try {
      await onRegenerate(post);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleGenerateImage = async (promptOverride?: string) => {
    if (!post) return;
    if (hasReachedAiImageLimit) {
      toast.error(POST_AI_IMAGE_LIMIT_MESSAGE);
      return;
    }
    const customPrompt = (promptOverride ?? imagePrompt).trim() || undefined;
    setIsGeneratingImage(true);
    setImageSourceDialogOpen(false);
    try {
      await onGenerateImage(post, customPrompt);
    } finally {
      setIsGeneratingImage(false);
      setImagePrompt("");
    }
  };

  const handleFileUpload = useCallback(
    async (file: File) => {
      if (!post) return;
      const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/webp",
      ];
      if (!allowedTypes.includes(file.type)) {
        toast.error("Only PNG, JPEG, GIF, and WebP images are supported");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image must be under 5MB");
        return;
      }
      setIsUploadingImage(true);
      setImageSourceDialogOpen(false);
      try {
        await onAttachImage(post, file);
        toast.success("Image attached!");
      } catch {
        toast.error("Failed to upload image");
      } finally {
        setIsUploadingImage(false);
      }
    },
    [post, onAttachImage],
  );

  const handleRemoveImage = async () => {
    if (!post) return;
    setImageDialogOpen(false);
    try {
      await onRemoveImage(post);
      toast.success("Image removed");
    } catch {
      toast.error("Failed to remove image");
    }
  };

  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      if (!open || !post || post.status === "published") return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) handleFileUpload(file);
          return;
        }
      }
    },
    [open, post, handleFileUpload],
  );

  useEffect(() => {
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [handlePaste]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      handleFileUpload(file);
    }
  };

  if (!post) return null;

  const isGenerating = post.status === "generating";
  const isPublished = post.status === "published";
  const isDisabled =
    isGenerating ||
    isPublishing ||
    isPublished ||
    !content ||
    content.length > characterLimit;
  const voiceStyle = VOICE_STYLES.find((s) => s.id === post.voiceStyleId);
  const hasCategory = !!post.categoryName?.trim();
  const hasVoiceStyle = !!voiceStyle;
  const hasReachedContentRegenLimit =
    (post.contentRegenerationCount ?? 0) >= MAX_POST_CONTENT_REGENERATIONS;
  const hasReachedAiImageLimit =
    (post.aiImageGenerationCount ?? 0) >= MAX_POST_AI_IMAGE_GENERATIONS;
  const hasReachedAiEditLimit = aiEditCount >= MAX_POST_AI_EDITS;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="max-w-2xl sm:max-w-2xl overflow-y-auto max-h-[90vh]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Edit Post
              {isPublished && (
                <Badge
                  variant="secondary"
                  className="bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                >
                  <Check className="h-3 w-3 mr-1" />
                  Published
                </Badge>
              )}
              {!isPublished &&
                post.scheduledDate <
                  new Date(new Date().setHours(0, 0, 0, 0)) && (
                  <Badge
                    variant="secondary"
                    className="bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300"
                  >
                    Outdated
                  </Badge>
                )}
            </DialogTitle>
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {format(post.scheduledDate, "EEEE, MMMM d, yyyy")}
            </span>
          </DialogHeader>

          <div className="space-y-4 min-w-0 overflow-hidden">
            {/* Scheduled Time */}
            <div className="space-y-2">
              <Label htmlFor="post-time">Scheduled Time</Label>
              <Input
                id="post-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => handleTimeChange(e.target.value)}
                disabled={isDisabled}
                className={`w-32 ${timeError ? "border-destructive" : ""}`}
              />
              {timeError && (
                <p className="text-sm text-destructive">{timeError}</p>
              )}
            </div>

            {/* Category */}
            {hasCategory && (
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
            )}

            {/* Voice Style and Author */}
            {hasVoiceStyle && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Tone of Voice</Label>
                  <Input
                    value={voiceStyle.name}
                    disabled
                    className="text-muted-foreground"
                  />
                </div>
                {post.voiceStyleId === "author" && post.authorUsername && (
                  <div className="space-y-2">
                    <Label>Author</Label>
                    <Input
                      value={`@${post.authorUsername}`}
                      disabled
                      className="text-muted-foreground"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Autoposting Toggle */}
            {!isPublished && (
              <div className="flex items-center justify-between p-3 rounded-md bg-muted/50">
                <div className="space-y-0.5">
                  <Label className="text-sm font-medium">
                    Enable autoposting
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {(autopostingEnabled ?? globalAutoposting)
                      ? "This post will be auto-published."
                      : "This post will not be auto-published. You'll get a reminder to post manually."}
                  </p>
                </div>
                <Switch
                  checked={autopostingEnabled ?? globalAutoposting}
                  onCheckedChange={(checked) => setAutopostingEnabled(checked)}
                />
              </div>
            )}

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="post-title">Title</Label>
              <Input
                id="post-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Post title..."
                disabled={isDisabled}
              />
            </div>

            {/* Content - compact preview */}
            <div className="space-y-2">
              <Label>Content</Label>
              <button
                type="button"
                className="w-full flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 text-sm hover:bg-accent/50 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => setContentEditDialogOpen(true)}
                disabled={isPublished}
              >
                <span className="truncate text-muted-foreground flex-1 min-w-0">
                  {content || "Write your post content..."}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs ${content.length > characterLimit ? "text-destructive font-medium" : "text-muted-foreground"}`}
                  >
                    {content.length}/{characterLimit}
                  </span>
                  <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </button>
            </div>

            {/* Time Gap Warning */}
            {timeWarning && !timeError && (
              <div className="space-y-2 p-3 rounded-md bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                <p className="text-sm text-amber-600 dark:text-amber-400">
                  {timeWarning}
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={warningConfirmed}
                    onChange={(e) => setWarningConfirmed(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-500 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-sm text-muted-foreground">
                    I understand and want to schedule at this time anyway
                  </span>
                </label>
              </div>
            )}

            {/* Image preview strip */}
            {post.imageUrl && (
              <div
                className="relative rounded-lg border overflow-hidden cursor-pointer group"
                onClick={() => setImageDialogOpen(true)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={post.imageUrl}
                  alt="Post image"
                  className="w-full h-32 object-cover"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                  <span className="text-white text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    Click to preview
                  </span>
                </div>
                {!isPublished && (
                  <button
                    className="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveImage();
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <Badge
                  variant="secondary"
                  className="absolute bottom-2 left-2 text-xs"
                >
                  {post.imageSource === "user" ? "Uploaded" : "AI Generated"}
                </Badge>
              </div>
            )}

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
                e.target.value = "";
              }}
            />

            {/* Actions */}
            <div className="flex items-center justify-between flex-wrap gap-2 pt-2">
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

              <div className="flex items-center gap-2 flex-wrap">
                {/* Image button - always visible */}
                {!isPublished && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setImageSourceDialogOpen(true)}
                    title={post.imageUrl ? "Change image" : "Add image"}
                    disabled={
                      isDisabled || isGeneratingImage || isUploadingImage
                    }
                  >
                    {isGeneratingImage || isUploadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Image className="h-4 w-4" />
                    )}
                  </Button>
                )}
                {/* Regenerate text button */}
                {!isPublished && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setRegenerateConfirmOpen(true)}
                    disabled={
                      isDisabled ||
                      isRegenerating ||
                      hasReachedContentRegenLimit
                    }
                    title={
                      hasReachedContentRegenLimit
                        ? POST_CONTENT_REGEN_LIMIT_MESSAGE
                        : "Regenerate post content"
                    }
                  >
                    {isRegenerating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </Button>
                )}
                {!isPublished && (
                  <Button
                    onClick={handleSave}
                    disabled={isDisabled}
                    variant="secondary"
                  >
                    Save
                  </Button>
                )}
                {!isPublished && (
                  <Button
                    onClick={async () => {
                      if (publishingRef.current) return;
                      publishingRef.current = true;
                      setIsPublishing(true);
                      try {
                        const response = await fetch("/api/twitter/tweet", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            text: content,
                            imageUrl:
                              attachImage && post.imageUrl
                                ? post.imageUrl
                                : undefined,
                          }),
                        });

                        if (!response.ok) {
                          const error = await response.json();
                          throw new Error(
                            error.error || "Failed to post tweet",
                          );
                        }

                        const result = await response.json();

                        // Update post as published with Twitter ID
                        await fetch(`/api/posts/${post.id}/publish`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            content,
                            tags: [],
                            twitterPostId: result.tweetId,
                          }),
                        });

                        toast.success("Tweet posted successfully!");
                        onPublish?.(post);
                        onOpenChange(false);
                      } catch (error) {
                        console.error("Failed to publish:", error);
                        toast.error(
                          error instanceof Error
                            ? error.message
                            : "Failed to post tweet",
                        );
                      } finally {
                        setIsPublishing(false);
                        publishingRef.current = false;
                      }
                    }}
                    disabled={
                      isGenerating ||
                      isPublishing ||
                      !content ||
                      content.length > characterLimit
                    }
                  >
                    {isPublishing ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      "Publish"
                    )}
                  </Button>
                )}
              </div>
            </div>
            {!isPublished && hasReachedContentRegenLimit && (
              <p className="text-sm text-muted-foreground text-right">
                {POST_CONTENT_REGEN_LIMIT_MESSAGE}
              </p>
            )}
            {!isPublished && post.imageUrl && (
              <div className="flex items-center gap-2 mt-2 justify-end">
                <Checkbox
                  id="attach-image"
                  checked={attachImage}
                  onCheckedChange={(checked) =>
                    setAttachImage(checked === true)
                  }
                />
                <Label
                  htmlFor="attach-image"
                  className="text-sm cursor-pointer"
                >
                  Attach image to post
                </Label>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Image Source Dialog */}
      <Dialog
        open={imageSourceDialogOpen}
        onOpenChange={(open) => {
          setImageSourceDialogOpen(open);
          if (!open) setShowImagePromptInput(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {post.imageUrl ? "Change Image" : "Add Image"}
            </DialogTitle>
          </DialogHeader>
          <div
            className={`grid grid-cols-2 gap-4 ${isDraggingOver ? "ring-2 ring-primary ring-offset-2 rounded-lg" : ""}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <button
              className="flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 border-dashed border-border hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-8 w-8 text-muted-foreground" />
              <div className="text-center">
                <p className="font-medium text-sm">Attach Image</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload, paste, or drag & drop
                </p>
              </div>
            </button>
            <button
              className="flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 border-dashed border-border hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border disabled:hover:bg-transparent"
              onClick={() => setShowImagePromptInput(true)}
              disabled={isGeneratingImage || hasReachedAiImageLimit}
            >
              {isGeneratingImage ? (
                <Loader2 className="h-8 w-8 text-muted-foreground animate-spin" />
              ) : (
                <Sparkles className="h-8 w-8 text-muted-foreground" />
              )}
              <div className="text-center">
                <p className="font-medium text-sm">Generate Image</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {hasReachedAiImageLimit
                    ? "AI generation unavailable for this post"
                    : "AI-powered image creation"}
                </p>
              </div>
            </button>
          </div>
          {hasReachedAiImageLimit && (
            <p className="text-sm text-muted-foreground">
              {POST_AI_IMAGE_LIMIT_MESSAGE}
            </p>
          )}
          {showImagePromptInput && (
            <div className="space-y-3 pt-2">
              <div className="space-y-2">
                <Label htmlFor="image-prompt" className="text-sm">
                  Image prompt{" "}
                  <span className="text-muted-foreground font-normal">
                    (optional)
                  </span>
                </Label>
                <Textarea
                  id="image-prompt"
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="Leave empty to use post content as prompt, or describe the image you want..."
                  rows={2}
                  className="resize-none text-sm"
                  autoFocus
                />
              </div>
              <Button
                className="w-full"
                onClick={() => handleGenerateImage()}
                disabled={isGeneratingImage || hasReachedAiImageLimit}
              >
                {isGeneratingImage ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Generate
                  </>
                )}
              </Button>
            </div>
          )}
          {isDraggingOver && (
            <p className="text-sm text-center text-primary font-medium">
              Drop image here
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Image Preview Dialog */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden">
          <div className="relative">
            <div className="absolute top-4 right-4 z-10 flex gap-2">
              {post.imageSource === "ai" && !hasReachedAiImageLimit && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setImageDialogOpen(false);
                    setImageSourceDialogOpen(true);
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
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setImageDialogOpen(false);
                  setImageSourceDialogOpen(true);
                }}
              >
                <ImagePlus className="h-4 w-4 mr-1" />
                Replace
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={handleRemoveImage}
              >
                <X className="h-4 w-4 mr-1" />
                Remove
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
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={post.imageUrl}
                alt="Post image"
                className="w-full h-auto"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Regenerate Confirmation Dialog */}
      <AlertDialog
        open={regenerateConfirmOpen}
        onOpenChange={setRegenerateConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate post?</AlertDialogTitle>
            <AlertDialogDescription>
              This will replace the current content with a newly generated
              version. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setRegenerateConfirmOpen(false);
                handleRegenerate();
              }}
            >
              Regenerate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Publish Confirmation Dialog */}
      <AlertDialog
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Did you publish the post?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm if you successfully published this post on Twitter/X.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, not yet</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await onPublish(post);
                setPublishConfirmOpen(false);
                onOpenChange(false);
              }}
            >
              Yes, I published it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Content Edit Dialog */}
      <Dialog
        open={contentEditDialogOpen}
        onOpenChange={setContentEditDialogOpen}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Content</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post content..."
              rows={10}
              className="resize-y min-h-[200px] max-h-[50vh]"
              autoFocus
            />
            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAiEditDialogOpen(true)}
                disabled={hasReachedAiEditLimit}
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                Edit with AI
              </Button>
              <p
                className={`text-xs ${content.length > characterLimit ? "text-destructive font-medium" : "text-muted-foreground"}`}
              >
                {content.length} / {characterLimit.toLocaleString()} characters
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Edit Dialog */}
      <Dialog
        open={aiEditDialogOpen}
        onOpenChange={(open) => {
          setAiEditDialogOpen(open);
          if (!open) setAiEditInstruction("");
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Edit with AI
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ai-instruction">
                What would you like to change?
              </Label>
              <Textarea
                id="ai-instruction"
                value={aiEditInstruction}
                onChange={(e) => setAiEditInstruction(e.target.value)}
                placeholder="e.g., Make it more casual, add emojis, shorten it, make it more engaging..."
                rows={3}
                className="resize-none"
                disabled={hasReachedAiEditLimit}
              />
            </div>
            {hasReachedAiEditLimit && (
              <p className="text-sm text-muted-foreground">
                {POST_AI_EDIT_LIMIT_MESSAGE}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setAiEditDialogOpen(false);
                  setAiEditInstruction("");
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  if (!aiEditInstruction.trim()) return;
                  if (hasReachedAiEditLimit) {
                    toast.error(POST_AI_EDIT_LIMIT_MESSAGE);
                    return;
                  }
                  setIsAiEditing(true);
                  try {
                    const response = await fetch("/api/posts/ai-edit", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        postId: post.id,
                        content,
                        instruction: aiEditInstruction,
                      }),
                    });
                    const data = await response.json().catch(() => null);
                    if (!response.ok) {
                      throw new Error(data?.error || "Failed to edit content");
                    }
                    setContent(data.content);
                    setAiEditCount(data.aiEditCount ?? aiEditCount + 1);
                    setAiEditDialogOpen(false);
                    setAiEditInstruction("");
                  } catch (error) {
                    console.error("AI edit failed:", error);
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "Failed to edit content",
                    );
                  } finally {
                    setIsAiEditing(false);
                  }
                }}
                disabled={
                  !aiEditInstruction.trim() ||
                  isAiEditing ||
                  hasReachedAiEditLimit
                }
              >
                {isAiEditing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Editing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Apply Changes
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
