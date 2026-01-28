"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { COLORS } from "./multi-range-slider";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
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
  }) => Promise<void>;
}

export function ScheduleSinglePostDialog({
  open,
  onOpenChange,
  categories,
  date,
  defaultTone = "professional",
  onSchedule,
}: ScheduleSinglePostDialogProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const [selectedVoiceStyleId, setSelectedVoiceStyleId] =
    useState<string>(defaultTone);
  const [postDescription, setPostDescription] = useState("");

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    const category = categories.find((c) => c.id === categoryId);
    setSelectedVoiceStyleId(category?.default_tone_of_voice || defaultTone);
  };

  const handleSubmit = () => {
    if (!selectedCategory) {
      toast.error("Please select a category");
      return;
    }

    const params = {
      date,
      categoryId: selectedCategory.id,
      categoryName: selectedCategory.name,
      categoryColor: selectedCategory.color || COLORS[0],
      voiceStyleId: selectedVoiceStyleId || undefined,
      postDescription: postDescription.trim() || undefined,
    };

    onOpenChange(false);
    setSelectedCategoryId(null);
    setSelectedVoiceStyleId(defaultTone);
    setPostDescription("");

    onSchedule(params).catch((error) => {
      console.error(error);
      toast.error("Failed to schedule post");
    });
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen) {
      // Reset to defaults when opening
      setSelectedCategoryId(null);
      setSelectedVoiceStyleId(defaultTone);
      setPostDescription("");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Schedule post for {format(date, "MMMM d, yyyy")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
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
                value={selectedVoiceStyleId}
                onChange={setSelectedVoiceStyleId}
                showAuthorStyle={false}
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
                className="min-h-[80px] max-h-[120px] resize-none"
              />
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
            <Button onClick={handleSubmit} disabled={!selectedCategoryId}>
              Schedule post
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
