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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { COLORS } from "./multi-range-slider";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";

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
  onSchedule: (params: {
    date: Date;
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    voiceStyleId?: string;
  }) => Promise<void>;
}

export function ScheduleSinglePostDialog({
  open,
  onOpenChange,
  categories,
  date,
  onSchedule,
}: ScheduleSinglePostDialogProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const [selectedVoiceStyleId, setSelectedVoiceStyleId] = useState<
    string | null
  >(null);

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    const category = categories.find((c) => c.id === categoryId);
    // Use category's default tone, or fall back to "professional"
    setSelectedVoiceStyleId(category?.default_tone_of_voice || "professional");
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
    };

    onOpenChange(false);
    setSelectedCategoryId(null);
    setSelectedVoiceStyleId(null);

    onSchedule(params).catch((error) => {
      console.error(error);
      toast.error("Failed to schedule post");
    });
  };

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
    if (!newOpen) {
      setSelectedCategoryId(null);
      setSelectedVoiceStyleId(null);
    }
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
              <Select
                value={selectedVoiceStyleId || ""}
                onValueChange={(value) =>
                  setSelectedVoiceStyleId(value || null)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select tone..." />
                </SelectTrigger>
                <SelectContent>
                  {VOICE_STYLES.filter((s) => !s.isAuthorStyle).map((style) => (
                    <SelectItem key={style.id} value={style.id}>
                      {style.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedCategory.default_tone_of_voice
                  ? "Using category default. Change if needed."
                  : "Optional: Select a tone for this post."}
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
