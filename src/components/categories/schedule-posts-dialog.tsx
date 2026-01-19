"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
  User,
  Loader2,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  VOICE_STYLES,
  DEFAULT_VOICE_STYLE,
  type VoiceStyle,
} from "@/lib/constants/voice-styles";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format, addDays, startOfDay } from "date-fns";
import {
  MultiRangeSlider,
  COLORS,
  type CategoryDistribution,
} from "./multi-range-slider";

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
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
}

export function SchedulePostsDialog({
  open,
  onOpenChange,
  categories,
  dailyPostsGoal,
  initialStartTime,
  initialTimeGap,
  onSchedulingPrefsChange,
  onSchedule,
}: SchedulePostsDialogProps) {
  const [dateRange, setDateRange] = useState<DateRangeType>("date");
  const [specificDate, setSpecificDate] = useState<string>(
    format(new Date(), "yyyy-MM-dd"),
  );
  const [selectedCategories, setSelectedCategories] = useState<
    CategoryDistribution[]
  >([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(DEFAULT_VOICE_STYLE);
  const [authorSource, setAuthorSource] = useState<"following" | "recommended">(
    "following",
  );
  const [selectedAuthor, setSelectedAuthor] = useState<Author | null>(null);
  const [followingList, setFollowingList] = useState<Author[]>([]);
  const [recommendedAuthors, setRecommendedAuthors] = useState<Author[]>([]);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [authorDialogOpen, setAuthorDialogOpen] = useState(false);

  // Fetch following list when dialog opens with following source
  useEffect(() => {
    if (
      authorDialogOpen &&
      authorSource === "following" &&
      followingList.length === 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingAuthors(true);
      fetch("/api/twitter/following")
        .then((res) => res.json())
        .then((data) => {
          setFollowingList(data.following || []);
        })
        .catch(console.error)
        .finally(() => setLoadingAuthors(false));
    }
  }, [authorDialogOpen, authorSource, followingList.length]);

  // Fetch recommended authors when dialog opens with recommended source
  useEffect(() => {
    if (
      authorDialogOpen &&
      authorSource === "recommended" &&
      selectedCategories.length > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingAuthors(true);
      const keywords = selectedCategories.map((c) => c.categoryName);
      fetch("/api/twitter/popular-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords }),
      })
        .then((res) => res.json())
        .then((data) => {
          setRecommendedAuthors(data.accounts || []);
        })
        .catch(console.error)
        .finally(() => setLoadingAuthors(false));
    }
  }, [authorDialogOpen, authorSource, selectedCategories]);

  // Update voice style when single category is selected
  useEffect(() => {
    if (selectedCategories.length === 1) {
      const selectedCat = selectedCategories[0];
      const category = categories.find((c) => c.id === selectedCat.categoryId);
      const defaultTone = category?.default_tone_of_voice || "professional";
      const style = VOICE_STYLES.find((s) => s.id === defaultTone);
      if (style) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVoiceStyle(style);
      }
    }
  }, [selectedCategories, categories]);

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
      // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const handleSubmit = () => {
    if (selectedCategories.length === 0) {
      toast.error("Please select at least one category");
      return;
    }

    // Validate author selection for author style
    if (voiceStyle.isAuthorStyle && !selectedAuthor) {
      toast.error("Please select an author for Author Style");
      return;
    }

    // Close dialog immediately and start generation in background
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

    onOpenChange(false);
    setSelectedCategories([]);
    setDateRange("date");
    setVoiceStyle(DEFAULT_VOICE_STYLE);
    setSelectedAuthor(null);

    // Start generation after closing (don't await)
    onSchedule(params).catch((error) => {
      console.error(error);
      toast.error("Failed to schedule posts");
    });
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[72rem] !max-w-3xl">
        <DialogHeader>
          <DialogTitle>Schedule posts</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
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
            <div className="space-y-2">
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
              <div className="flex gap-2">
                <Select
                  value={voiceStyle.id}
                  onValueChange={(id) => {
                    const style = VOICE_STYLES.find((s) => s.id === id);
                    if (style) {
                      setVoiceStyle(style);
                      if (!style.isAuthorStyle) {
                        setSelectedAuthor(null);
                      }
                    }
                  }}
                >
                  <SelectTrigger
                    className={voiceStyle.isAuthorStyle ? "flex-1" : "w-full"}
                  >
                    <SelectValue placeholder="Select voice style" />
                  </SelectTrigger>
                  <SelectContent>
                    {VOICE_STYLES.map((style) => (
                      <SelectItem
                        key={style.id}
                        value={style.id}
                        className={cn(style.isAuthorStyle && "font-semibold")}
                      >
                        <div className="flex items-center gap-2">
                          {style.isAuthorStyle && (
                            <Sparkles className="h-3 w-3 text-amber-500" />
                          )}
                          <span>{style.name}</span>
                          {style.isDefault && (
                            <span className="text-xs text-muted-foreground">
                              (default)
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Author Select (only visible for Author Style) */}
                {voiceStyle.isAuthorStyle && (
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "min-w-[180px] justify-start gap-2",
                      selectedAuthor && "border-amber-500",
                    )}
                    onClick={() => setAuthorDialogOpen(true)}
                  >
                    {selectedAuthor ? (
                      <>
                        <User className="h-4 w-4" />
                        <span className="truncate">
                          @{selectedAuthor.username}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        <span>Select Author</span>
                      </>
                    )}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {voiceStyle.description}
              </p>
            </div>
          )}

          {/* Author Selection Dialog */}
          <Dialog open={authorDialogOpen} onOpenChange={setAuthorDialogOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  Select Author to Copy Style
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {/* Source Toggle */}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={
                      authorSource === "following" ? "default" : "outline"
                    }
                    size="sm"
                    className="flex-1"
                    onClick={() => setAuthorSource("following")}
                  >
                    Your Followings
                  </Button>
                  <Button
                    type="button"
                    variant={
                      authorSource === "recommended" ? "default" : "outline"
                    }
                    size="sm"
                    className="flex-1"
                    onClick={() => setAuthorSource("recommended")}
                    disabled={selectedCategories.length === 0}
                  >
                    Recommended
                  </Button>
                </div>
                {authorSource === "recommended" &&
                  selectedCategories.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Select categories first to get recommendations
                    </p>
                  )}

                {/* Author List */}
                {loadingAuthors ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <div className="max-h-[300px] overflow-y-auto space-y-1">
                    {(authorSource === "following"
                      ? followingList
                      : recommendedAuthors
                    ).map((author) => (
                      <button
                        key={author.id}
                        type="button"
                        onClick={() => {
                          setSelectedAuthor(author);
                          setAuthorDialogOpen(false);
                        }}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-md text-left transition-colors",
                          selectedAuthor?.id === author.id
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted",
                        )}
                      >
                        {author.avatar ? (
                          <img
                            src={author.avatar}
                            alt={author.name}
                            className="w-10 h-10 rounded-full"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                            <User className="h-5 w-5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {author.name}
                          </p>
                          <p
                            className={cn(
                              "text-xs truncate",
                              selectedAuthor?.id === author.id
                                ? "text-primary-foreground/70"
                                : "text-muted-foreground",
                            )}
                          >
                            @{author.username}
                          </p>
                        </div>
                      </button>
                    ))}
                    {(authorSource === "following"
                      ? followingList
                      : recommendedAuthors
                    ).length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-8">
                        {authorSource === "following"
                          ? "No accounts found in your following list"
                          : "No recommended authors found"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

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
                      value={initialTimeGap}
                      onChange={(e) =>
                        handleTimeGapChange(Number(e.target.value))
                      }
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
            <Button
              onClick={handleSubmit}
              disabled={selectedCategories.length === 0}
            >
              Schedule {totalPosts} posts
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
