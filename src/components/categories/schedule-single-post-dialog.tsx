"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { COLORS } from "./multi-range-slider";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
import {
  VOICE_STYLES,
  DEFAULT_VOICE_STYLE,
  type VoiceStyle,
} from "@/lib/constants/voice-styles";
import { cn } from "@/lib/utils";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
  type AdvancedOnboardingTargetId,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

import { Loader } from "@/components/ui/loader";

interface Author {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  author_username: string | null;
}

interface ScheduleSinglePostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  date: Date;
  defaultTone?: string;
  onSchedule: (params: {
    date: Date;
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    voiceStyleId?: string;
    postDescription?: string;
    authorUsername?: string;
  }) => Promise<void>;
  remainingCapacity: number;
  capacityMessage?: string | null;
  onboardingTargetId?: AdvancedOnboardingTargetId;
}

export function ScheduleSinglePostDialog({
  open,
  onOpenChange,
  categories,
  date,
  defaultTone = "professional",
  onSchedule,
  remainingCapacity,
  capacityMessage = null,
  onboardingTargetId,
}: ScheduleSinglePostDialogProps) {
  const advancedOnboarding = useAdvancedOnboarding();
  const onboardingTarget = useAdvancedOnboardingTarget(onboardingTargetId ?? null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const defaultStyle =
    VOICE_STYLES.find((s) => s.id === defaultTone) || DEFAULT_VOICE_STYLE;
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(defaultStyle);
  const [selectedAuthor, setSelectedAuthor] = useState<Author | null>(null);
  const [postDescription, setPostDescription] = useState("");

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    const category = categories.find((c) => c.id === categoryId);
    const categoryTone = category?.default_tone_of_voice || defaultTone;
    const style =
      VOICE_STYLES.find((s) => s.id === categoryTone) || defaultStyle;
    setVoiceStyle(style);
    // Don't reset author here - let ToneOfVoicePicker handle it via initialAuthorUsername
  };

  const [isScheduling, setIsScheduling] = useState(false);

  const handleSubmit = async () => {
    if (!selectedCategory) {
      toast.error("Please select a category");
      return;
    }

    // Validate author selection for author style
    if (voiceStyle.isAuthorStyle && !selectedAuthor) {
      toast.error("Please select an author for Author Style");
      return;
    }

    if (remainingCapacity <= 0) {
      toast.error(capacityMessage || "Monthly post limit reached");
      return;
    }

    setIsScheduling(true);

    try {
      const params = {
        date,
        categoryId: selectedCategory.id,
        categoryName: selectedCategory.name,
        categoryColor: selectedCategory.color || COLORS[0],
        voiceStyleId: voiceStyle.id,
        postDescription: postDescription.trim() || undefined,
        authorUsername: selectedAuthor?.username,
      };

      await onSchedule(params);
      if (onboardingTargetId) {
        advancedOnboarding.completeActionStep(onboardingTargetId);
      }

      // Only close and reset after successful schedule
      onOpenChange(false);
      setSelectedCategoryId(null);
      setVoiceStyle(defaultStyle);
      setSelectedAuthor(null);
      setPostDescription("");
    } catch (error) {
      console.error(error);
      toast.error("Failed to schedule post");
    } finally {
      setIsScheduling(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen) {
      // Reset to defaults when opening
      setSelectedCategoryId(null);
      setVoiceStyle(defaultStyle);
      setSelectedAuthor(null);
      setPostDescription("");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <div
          ref={onboardingTarget.ref}
          className={cn(
            "-m-6 space-y-4 rounded-lg p-6 pr-12",
            onboardingTarget.isActive && "relative z-[70]",
          )}
        >
          <DialogHeader>
            <DialogTitle>
              Schedule post for {format(date, "MMMM d, yyyy")}
            </DialogTitle>
          </DialogHeader>
          {/* Category Selection */}
          <div className="space-y-2">
            <Label>Select category</Label>

            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No categories available. Create categories first.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-2 border rounded-md">
                {categories.map((category) => {
                  const isSelected = selectedCategoryId === category.id;
                  return (
                    <Badge
                      key={category.id}
                      variant={isSelected ? "default" : "outline"}
                      className="cursor-pointer"
                      onClick={() => handleCategorySelect(category.id)}
                    >
                      {category.name}
                      {isSelected && <Check className="h-3 w-3 ml-1" />}
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tone of Voice Selection - only shown when category is selected */}
          {selectedCategory && (
            <div className="space-y-2">
              <Label>Tone of Voice</Label>
              <ToneOfVoicePicker
                value={voiceStyle.id}
                onChange={(id) => {
                  const style = VOICE_STYLES.find((s) => s.id === id);
                  if (style) {
                    setVoiceStyle(style);
                    if (!style.isAuthorStyle) {
                      setSelectedAuthor(null);
                    }
                  }
                }}
                selectedAuthor={selectedAuthor}
                onAuthorChange={setSelectedAuthor}
                showAuthorStyle={true}
                initialAuthorUsername={
                  selectedCategory?.author_username || null
                }
              />
            </div>
          )}

          {/* Post Description - only shown when category is selected */}
          {selectedCategory && (
            <div className="space-y-2">
              <Label>Post Description (optional)</Label>
              <Textarea
                value={postDescription}
                onChange={(e) => setPostDescription(e.target.value)}
                placeholder="Describe what this specific post should include..."
                className="min-h-[80px] max-h-[120px] resize-none" />
              <p className="text-xs text-muted-foreground">
                Add specific details or topics to include in this post.
              </p>
            </div>
          )}

          {/* Submit */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    onClick={handleSubmit}
                    disabled={
                      !selectedCategoryId ||
                      isScheduling ||
                      remainingCapacity <= 0
                    }
                  >
                    {isScheduling && (
                      <Loader className="h-4 w-4 mr-2" />
                    )}
                    Schedule post
                  </Button>
                </span>
              </TooltipTrigger>
              {capacityMessage && (
                <TooltipContent side="top" className="max-w-[300px]">
                  <p className="text-xs">{capacityMessage}</p>
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
