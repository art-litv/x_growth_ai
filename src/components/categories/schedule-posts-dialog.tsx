"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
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
import { Input } from "@/components/ui/input";
import { X, ChevronDown, ChevronUp } from "lucide-react";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
import {
  VOICE_STYLES,
  DEFAULT_VOICE_STYLE,
  type VoiceStyle,
} from "@/lib/constants/voice-styles";
import { toast } from "sonner";
import { format, addDays, startOfDay } from "date-fns";
import {
  MultiRangeSlider,
  COLORS,
  type CategoryDistribution,
} from "./multi-range-slider";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  author_username: string | null;
}

type DateRangeType = "date" | "week" | "month";

interface Author {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
}

interface SchedulePostsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  dailyPostsGoal: number;
  defaultTone?: string;
  initialStartTime: string;
  initialTimeGap: number;
  onSchedulingPrefsChange: (startTime: string, timeGap: number) => void;
  onSchedule: (params: {
    dateRange: DateRangeType;
    specificDate: Date | null;
    categories: CategoryDistribution[];
    totalPosts: number;
    postsPerDay: number;
    days: number;
    startTime: string;
    timeGapMinutes: number;
    voiceStyle?: VoiceStyle;
    authorUsername?: string;
  }) => Promise<void>;
  remainingCapacity: number;
  capacityMessage?: string | null;
}

export function SchedulePostsDialog({
  open,
  onOpenChange,
  categories,
  dailyPostsGoal,
  defaultTone = "professional",
  initialStartTime,
  initialTimeGap,
  onSchedulingPrefsChange,
  onSchedule,
  remainingCapacity,
  capacityMessage = null,
}: SchedulePostsDialogProps) {
  const [dateRange, setDateRange] = useState<DateRangeType>("date");
  const [specificDate, setSpecificDate] = useState<string>(
    format(new Date(), "yyyy-MM-dd"),
  );
  const [selectedCategories, setSelectedCategories] = useState<
    CategoryDistribution[]
  >([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const defaultStyle =
    VOICE_STYLES.find((s) => s.id === defaultTone) || DEFAULT_VOICE_STYLE;
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(defaultStyle);
  const [selectedAuthor, setSelectedAuthor] = useState<Author | null>(null);
  const [timeGapInput, setTimeGapInput] = useState(String(initialTimeGap));

  // Update voice style and author when single category is selected
  useEffect(() => {
    if (selectedCategories.length === 1) {
      const selectedCat = selectedCategories[0];
      const category = categories.find((c) => c.id === selectedCat.categoryId);
      const categoryTone = category?.default_tone_of_voice || defaultTone;
      const style = VOICE_STYLES.find((s) => s.id === categoryTone);
      if (style) {
        setVoiceStyle(style);
      }
      // Preselect author from category if available
      if (category?.author_username) {
        // The ToneOfVoicePicker will load the author based on initialAuthorUsername
        // We don't set selectedAuthor here because the author data needs to be fetched
      }
    }
  }, [selectedCategories, categories, defaultTone]);

  // Use global preferences directly - they're already synced via localStorage
  const handleStartTimeChange = (value: string) => {
    onSchedulingPrefsChange(value, initialTimeGap);
  };

  const handleTimeGapChange = (value: number) => {
    onSchedulingPrefsChange(initialStartTime, value);
  };

  const today = format(new Date(), "yyyy-MM-dd");

  const { totalPosts, days, postsPerDay } = useMemo(() => {
    let d = 1;
    if (dateRange === "week") d = 7;
    if (dateRange === "month") d = 30;

    const total = d * dailyPostsGoal;
    console.log(
      `[ScheduleDialog] dateRange=${dateRange}, days=${d}, dailyPostsGoal=${dailyPostsGoal}, totalPosts=${total}`,
    );
    return { totalPosts: total, days: d, postsPerDay: dailyPostsGoal };
  }, [dateRange, dailyPostsGoal]);

  const maxCategories = totalPosts;

  // Calculate post-based distribution for N categories
  const calculateDistribution = useCallback(
    (numCategories: number): number[] => {
      if (numCategories === 0) return [];
      if (numCategories === 1) return [100];

      // Distribute posts as evenly as possible
      const postsPerCategory = Math.floor(totalPosts / numCategories);
      const extraPosts = totalPosts % numCategories;

      const percentages: number[] = [];
      for (let i = 0; i < numCategories; i++) {
        const posts = postsPerCategory + (i < extraPosts ? 1 : 0);
        percentages.push(Math.round((posts / totalPosts) * 100));
      }

      // Ensure total is exactly 100
      const total = percentages.reduce((sum, p) => sum + p, 0);
      if (total !== 100) {
        percentages[0] += 100 - total;
      }

      return percentages;
    },
    [totalPosts],
  );

  // Reset distribution when totalPosts changes (date range switch)
  useEffect(() => {
    if (selectedCategories.length > 0) {
      const percentages = calculateDistribution(selectedCategories.length);
      setSelectedCategories((prev) =>
        prev.map((c, i) => ({
          ...c,
          percentage: percentages[i],
        })),
      );
    }
  }, [totalPosts]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleCategory = useCallback(
    (category: Category) => {
      setSelectedCategories((prev) => {
        const exists = prev.find((c) => c.categoryId === category.id);
        if (exists) {
          // Remove category and redistribute
          const remaining = prev.filter((c) => c.categoryId !== category.id);
          if (remaining.length === 0) return [];

          const percentages = calculateDistribution(remaining.length);
          return remaining.map((c, i) => ({
            ...c,
            percentage: percentages[i],
          }));
        } else {
          // If only 1 post allowed, switch to the new category (radio behavior)
          if (maxCategories === 1) {
            return [
              {
                categoryId: category.id,
                categoryName: category.name,
                percentage: 100,
                color: category.color || COLORS[0],
              },
            ];
          }

          // Add category if under limit
          if (prev.length >= maxCategories) {
            toast.error(
              `Maximum ${maxCategories} categories for ${totalPosts} posts`,
            );
            return prev;
          }

          const newCategories = [
            ...prev,
            {
              categoryId: category.id,
              categoryName: category.name,
              percentage: 0,
              color: category.color || COLORS[prev.length % COLORS.length],
            },
          ];

          // Redistribute based on posts
          const percentages = calculateDistribution(newCategories.length);
          return newCategories.map((c, i) => ({
            ...c,
            percentage: percentages[i],
          }));
        }
      });
    },
    [maxCategories, totalPosts, calculateDistribution],
  );

  const handleDistributionChange = useCallback(
    (newDistribution: CategoryDistribution[]) => {
      setSelectedCategories(newDistribution);
    },
    [],
  );

  const [isScheduling, setIsScheduling] = useState(false);
  const isOverCapacity = totalPosts > remainingCapacity;
  const activeCapacityMessage =
    capacityMessage ||
    (isOverCapacity
      ? `This request needs ${totalPosts} post generation ${totalPosts === 1 ? "slot" : "slots"}, but you only have ${remainingCapacity} ${remainingCapacity === 1 ? "slot" : "slots"} remaining this month after accounting for pending scheduled posts.`
      : null);

  const handleSubmit = async () => {
    if (selectedCategories.length === 0) {
      toast.error("Please select at least one category");
      return;
    }

    // Validate author selection for author style
    if (voiceStyle.isAuthorStyle && !selectedAuthor) {
      toast.error("Please select an author for Author Style");
      return;
    }

    if (isOverCapacity || remainingCapacity <= 0) {
      toast.error(activeCapacityMessage || "Monthly post limit reached");
      return;
    }

    setIsScheduling(true);

    try {
      const params = {
        dateRange,
        specificDate: dateRange === "date" ? new Date(specificDate) : null,
        categories: [...selectedCategories],
        totalPosts,
        postsPerDay,
        days,
        startTime: initialStartTime,
        timeGapMinutes: initialTimeGap,
        voiceStyle,
        authorUsername: selectedAuthor?.username,
      };

      await onSchedule(params);

      // Only close and reset after successful schedule
      onOpenChange(false);
      setSelectedCategories([]);
      setDateRange("date");
      setVoiceStyle(DEFAULT_VOICE_STYLE);
      setSelectedAuthor(null);
    } catch (error) {
      console.error(error);
      toast.error("Failed to schedule posts");
    } finally {
      setIsScheduling(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen) {
      // Reset all state when opening
      setDateRange("date");
      setSpecificDate(format(new Date(), "yyyy-MM-dd"));
      const style =
        VOICE_STYLES.find((s) => s.id === defaultTone) || DEFAULT_VOICE_STYLE;
      setVoiceStyle(style);
      setSelectedCategories([]);
      setSelectedAuthor(null);
    }
    onOpenChange(newOpen);
  };

  const getDateRangeDescription = () => {
    if (dateRange === "date") {
      return `Generate ${totalPosts} post${totalPosts > 1 ? "s" : ""} for ${format(new Date(specificDate), "MMM d, yyyy")}`;
    }
    if (dateRange === "week") {
      const start = startOfDay(new Date());
      const end = addDays(start, 6);
      return `Generate ${totalPosts} posts (${postsPerDay}/day) for ${format(start, "MMM d")} - ${format(end, "MMM d, yyyy")}`;
    }
    if (dateRange === "month") {
      const start = startOfDay(new Date());
      const end = addDays(start, 29);
      return `Generate ${totalPosts} posts (${postsPerDay}/day) for ${format(start, "MMM d")} - ${format(end, "MMM d, yyyy")}`;
    }
    return "";
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[72rem] !max-w-3xl overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>Schedule posts</DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-5">
          {/* Date Range Selection */}
          <div className="space-y-2">
            <Label>Schedule for</Label>
            <div className="flex gap-2">
              {(["date", "week", "month"] as DateRangeType[]).map((type) => (
                <Button
                  key={type}
                  variant={dateRange === type ? "default" : "outline"}
                  size="sm"
                  onClick={() => setDateRange(type)}
                  className="capitalize"
                >
                  {type}
                </Button>
              ))}
            </div>

            {dateRange === "date" && (
              <div className="pt-2">
                <Input
                  type="date"
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  min={today}
                />
              </div>
            )}

            <p className="text-sm text-muted-foreground">
              {getDateRangeDescription()}
            </p>
          </div>

          {/* Categories Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Topics</Label>
            </div>

            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No topics available. Create topics first.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border rounded-md">
                {categories.map((category) => {
                  const isSelected = selectedCategories.some(
                    (c) => c.categoryId === category.id,
                  );
                  return (
                    <Badge
                      key={category.id}
                      variant={isSelected ? "default" : "outline"}
                      className="cursor-pointer"
                      onClick={() => toggleCategory(category)}
                    >
                      {category.name}
                      {isSelected && <X className="h-3 w-3 ml-1" />}
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>

          {/* Distribution Slider */}
          {selectedCategories.length ? (
            <div className="min-w-0 max-w-full space-y-2">
              <Label>Distribution</Label>
              <MultiRangeSlider
                categories={selectedCategories}
                onChange={handleDistributionChange}
                totalPosts={totalPosts}
              />
            </div>
          ) : null}

          {/* Posts breakdown */}
          {selectedCategories.length > 0 && (
            <div className="p-3 bg-muted/50 rounded-md space-y-1">
              <p className="text-sm font-medium">Posts breakdown:</p>
              {selectedCategories.map((cat) => {
                const postsForCategory = Math.round(
                  (cat.percentage / 100) * totalPosts,
                );
                return (
                  <p
                    key={cat.categoryId}
                    className="text-xs text-muted-foreground"
                  >
                    • {cat.categoryName}: {postsForCategory} post
                    {postsForCategory !== 1 ? "s" : ""}
                  </p>
                );
              })}
            </div>
          )}

          {/* Voice Style Selection (only show when exactly one category selected) */}
          {selectedCategories.length === 1 && (
            <div className="space-y-2">
              <Label>Style of Voice</Label>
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
                  selectedCategories.length === 1
                    ? categories.find(
                        (c) => c.id === selectedCategories[0].categoryId,
                      )?.author_username
                    : null
                }
              />
            </div>
          )}

          {/* Advanced Settings */}
          <div className="space-y-3">
            <button
              type="button"
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              Advanced settings
            </button>

            {showAdvanced && (
              <div className="space-y-3 p-3 border rounded-md bg-muted/30">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="start-time">Start time</Label>
                    <Input
                      id="start-time"
                      type="time"
                      value={initialStartTime}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      First post of each day
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="time-gap">Time gap (minutes)</Label>
                    <Input
                      id="time-gap"
                      type="number"
                      min={5}
                      max={480}
                      value={timeGapInput}
                      onChange={(e) => {
                        setTimeGapInput(e.target.value);
                        const num = Number(e.target.value);
                        if (e.target.value && !isNaN(num)) {
                          handleTimeGapChange(num);
                        }
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Between same-day posts
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Submit */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    onClick={handleSubmit}
                    disabled={
                      selectedCategories.length === 0 ||
                      isScheduling ||
                      isOverCapacity ||
                      remainingCapacity <= 0
                    }
                  >
                    {isScheduling && (
                      <OrbitLoader className="h-4 w-4 mr-2" />
                    )}
                    Schedule {totalPosts} posts
                  </Button>
                </span>
              </TooltipTrigger>
              {activeCapacityMessage && (
                <TooltipContent side="top" className="max-w-[300px]">
                  <p className="text-xs">{activeCapacityMessage}</p>
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
