"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface CategoryDistribution {
  categoryId: string;
  categoryName: string;
  percentage: number;
  color: string;
}

interface MultiRangeSliderProps {
  categories: CategoryDistribution[];
  onChange: (categories: CategoryDistribution[]) => void;
  totalPosts: number;
  className?: string;
}

const COLORS = [
  "#3b82f6", // blue
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#84cc16", // lime
];

export function MultiRangeSlider({
  categories,
  onChange,
  totalPosts,
  className,
}: MultiRangeSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<number | null>(null);

  const handleMouseDown = useCallback((index: number) => {
    setIsDragging(index);
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsDragging(null);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (isDragging === null || !containerRef.current) return;
      if (categories.length < 2) return;
      if (totalPosts === 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const rawPercentage = Math.max(0, Math.min(100, (x / rect.width) * 100));

      // Convert percentage to post count and snap
      const targetPosts = Math.round((rawPercentage / 100) * totalPosts);

      // Calculate current cumulative posts up to and including the dragged category
      let currentPosts = 0;
      for (let i = 0; i <= isDragging; i++) {
        currentPosts += Math.round(
          (categories[i].percentage / 100) * totalPosts
        );
      }

      // Calculate the post difference
      const postDiff = targetPosts - currentPosts;
      if (postDiff === 0) return;

      // Calculate new post counts
      const currentCategoryPosts = Math.round(
        (categories[isDragging].percentage / 100) * totalPosts
      );
      const nextCategoryPosts = Math.round(
        (categories[isDragging + 1].percentage / 100) * totalPosts
      );

      const newCurrentPosts = currentCategoryPosts + postDiff;
      const newNextPosts = nextCategoryPosts - postDiff;

      // Ensure both categories have at least 1 post
      if (newCurrentPosts < 1 || newNextPosts < 1) return;

      // Convert back to percentages
      const newCurrentPercentage = Math.round(
        (newCurrentPosts / totalPosts) * 100
      );
      const newNextPercentage = Math.round((newNextPosts / totalPosts) * 100);

      const newCategories = [...categories];
      newCategories[isDragging] = {
        ...newCategories[isDragging],
        percentage: newCurrentPercentage,
      };
      newCategories[isDragging + 1] = {
        ...newCategories[isDragging + 1],
        percentage: newNextPercentage,
      };

      onChange(newCategories);
    },
    [isDragging, categories, onChange, totalPosts]
  );

  useEffect(() => {
    if (isDragging !== null) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      return () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  if (categories.length === 0) {
    return (
      <div className={cn("h-10 bg-muted rounded-md", className)}>
        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
          Select categories to see distribution
        </div>
      </div>
    );
  }

  if (categories.length === 1) {
    return (
      <div className={cn("space-y-2", className)}>
        <div className="h-10 rounded-md overflow-hidden flex">
          <div
            className="h-full flex items-center justify-center text-white text-sm font-medium"
            style={{ width: "100%", backgroundColor: categories[0].color }}
          >
            {categories[0].categoryName} - 100%
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div
        ref={containerRef}
        className="h-10 rounded-md overflow-hidden flex relative select-none"
      >
        {categories.map((category, index) => (
          <div
            key={category.categoryId}
            className="h-full flex items-center justify-center text-white text-xs font-medium relative"
            style={{
              width: `${category.percentage}%`,
              backgroundColor: category.color,
            }}
          >
            <span className="truncate px-1">
              {category.percentage >= 15 ? `${category.categoryName} - ` : ""}
              {Math.round(category.percentage)}%
            </span>
            {index < categories.length - 1 && (
              <div
                className="absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize z-10 flex items-center justify-center hover:bg-black/20 transition-colors"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleMouseDown(index);
                }}
              >
                <div className="w-0.5 h-6 bg-white/50 rounded-full" />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <div
            key={category.categoryId}
            className="flex items-center gap-1.5 text-xs"
          >
            <div
              className="w-3 h-3 rounded-sm"
              style={{ backgroundColor: category.color }}
            />
            <span className="text-muted-foreground">
              {category.categoryName}: {Math.round(category.percentage)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export { COLORS };
export type { CategoryDistribution };
