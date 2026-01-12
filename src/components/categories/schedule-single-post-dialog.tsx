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
import { Check } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { COLORS } from "./multi-range-slider";

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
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
    null
  );

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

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
    };

    onOpenChange(false);
    setSelectedCategoryId(null);

    onSchedule(params).catch((error) => {
      console.error(error);
      toast.error("Failed to schedule post");
    });
  };

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
    if (!newOpen) {
      setSelectedCategoryId(null);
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
                      onClick={() => setSelectedCategoryId(category.id)}
                    >
                      {category.name}
                      {isSelected && <Check className="h-3 w-3 ml-1" />}
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>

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
