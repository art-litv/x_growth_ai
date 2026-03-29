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

  const getSegmentLabel = useCallback((category: CategoryDistribution) => {
    const percentage = Math.round(category.percentage);
    return category.percentage >= 15
      ? `${category.categoryName} - ${percentage}%`
      : `${percentage}%`;
  }, []);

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
    return null;
  }

  if (categories.length === 1) {
    return (
      <div className={cn("w-full min-w-0 max-w-full space-y-2", className)}>
        <div className="flex h-10 w-full max-w-full overflow-hidden rounded-md">
          <div
            className="flex h-full w-full min-w-0 items-center justify-center overflow-hidden px-2 text-xs font-medium text-white"
            style={{
              backgroundColor: categories[0].color,
            }}
            title={`${categories[0].categoryName} - 100%`}
          >
            <span className="block w-full truncate text-center leading-none">
              {categories[0].categoryName} - 100%
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("w-full min-w-0 max-w-full space-y-2", className)}>
      <div
        ref={containerRef}
        className="relative flex h-10 w-full max-w-full select-none overflow-hidden rounded-md"
      >
        {categories.map((category, index) => (
          <div
            key={category.categoryId}
            className="relative flex h-full min-w-0 items-center justify-center overflow-hidden text-[10px] font-medium text-white sm:text-xs"
            style={{
              width: `${category.percentage}%`,
              backgroundColor: category.color,
            }}
            title={`${category.categoryName} - ${Math.round(category.percentage)}%`}
          >
            <span className="block w-full truncate px-1.5 text-center leading-none">
              {getSegmentLabel(category)}
            </span>
            {index < categories.length - 1 && (
              <div
                className="absolute right-0 top-0 bottom-0 z-10 flex w-3 cursor-ew-resize items-center justify-center transition-colors hover:bg-black/20"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleMouseDown(index);
                }}
              >
                <div className="h-6 w-0.5 rounded-full bg-white/50" />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex max-w-full flex-wrap gap-x-3 gap-y-1 overflow-y-auto">
        {categories.map((category) => (
          <div
            key={category.categoryId}
            className="flex min-w-0 max-w-full items-center gap-1.5 text-xs"
          >
            <div
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ backgroundColor: category.color }}
            />
            <span
              className="block max-w-full truncate text-muted-foreground"
              title={`${category.categoryName}: ${Math.round(category.percentage)}%`}
            >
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
