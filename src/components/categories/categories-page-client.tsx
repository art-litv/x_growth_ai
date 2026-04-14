"use client";

import {
  useState,
  useRef,
  useCallback,
  useEffect,
  useSyncExternalStore,
} from "react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Layers,
  CalendarPlus,
  Trash2,
  CalendarX2,
  X,
  Bot,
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
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { SchedulePostsDialog } from "./schedule-posts-dialog";
import { type VoiceStyle } from "@/lib/constants/voice-styles";
import { ScheduleSinglePostDialog } from "./schedule-single-post-dialog";
import { PostEditDialog } from "./post-edit-dialog";
import { SchedulingHistoryDrawer } from "./scheduling-history-drawer";
import { CalendarSidebar } from "./calendar-sidebar";
import { type CategoryDistribution } from "./multi-range-slider";
import {
  POST_AI_IMAGE_LIMIT_MESSAGE,
  POST_CONTENT_REGEN_LIMIT_MESSAGE,
} from "@/lib/posts/ai-generation-limits";
import {
  CalendarProvider,
  CalendarHeader,
  CalendarBody,
  CalendarWeekBody,
  CalendarItem,
  useCalendarMonth,
  useCalendarYear,
  useCalendarViewMode,
  type HeatmapCell,
} from "@/components/ui/calendar";
import { addDays } from "date-fns";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

// Color utilities for calendar items
const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 };
};

const lightenColor = (hex: string, percent: number) => {
  const { r, g, b } = hexToRgb(hex);
  const lighten = (c: number) =>
    Math.min(255, Math.floor(c + (255 - c) * percent));
  return `rgb(${lighten(r)}, ${lighten(g)}, ${lighten(b)})`;
};

const darkenColor = (hex: string, percent: number) => {
  const { r, g, b } = hexToRgb(hex);
  const darken = (c: number) => Math.floor(c * (1 - percent));
  return `rgb(${darken(r)}, ${darken(g)}, ${darken(b)})`;
};

interface Keyword {
  id: string;
  keyword: string;
}

interface CategoryKeyword {
  id: string;
  keyword: Keyword | null;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  author_username: string | null;
  category_keywords: CategoryKeyword[];
  category_followers: { id: string; twitter_username: string }[];
}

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
  fromAgent?: boolean;
  contentRegenerationCount?: number;
  aiImageGenerationCount?: number;
  aiEditCount?: number;
}

interface CategoriesPageClientProps {
  initialCategories: Category[];
  globalKeywords: Keyword[];
  dailyPostsGoal?: number;
  defaultToneOfVoice?: string;
  initialScheduledPosts?: ScheduledPost[];
  schedulingStartTime: string;
  schedulingTimeGap: number;
  twitterCharacterLimit: number;
  allowHeatmap?: boolean;
  monthlyPostCount: number;
  maxPostsPerMonth: number;
}

// List View Component
function ListView({
  posts,
  onPostClick,
  onDeletePost,
  isDarkMode,
}: {
  posts: ScheduledPost[];
  onPostClick: (post: ScheduledPost) => void;
  onDeletePost: (post: ScheduledPost) => void;
  isDarkMode: boolean;
}) {
  const [month] = useCalendarMonth();
  const [year] = useCalendarYear();
  const [postToDelete, setPostToDelete] = useState<ScheduledPost | null>(null);

  // Filter posts for current month
  const postsInMonth = posts.filter((post) => {
    const postDate = post.scheduledDate;
    return postDate.getMonth() === month && postDate.getFullYear() === year;
  });

  // Group posts by day and sort by time within each day
  const postsByDay = postsInMonth.reduce(
    (acc, post) => {
      const dateKey = post.scheduledDate.toDateString();
      if (!acc[dateKey]) {
        acc[dateKey] = [];
      }
      acc[dateKey].push(post);
      return acc;
    },
    {} as Record<string, ScheduledPost[]>,
  );

  // Sort posts within each day by scheduled time
  Object.keys(postsByDay).forEach((dateKey) => {
    postsByDay[dateKey].sort(
      (a, b) => a.scheduledDate.getTime() - b.scheduledDate.getTime(),
    );
  });

  // Sort days
  const sortedDays = Object.keys(postsByDay).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime(),
  );

  if (sortedDays.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
        <CalendarX2 className="h-16 w-16 mb-4 opacity-50" />
        <p className="text-lg font-medium">No posts found</p>
        <p className="text-sm pt-2">
          There are no posts scheduled for this time period.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-6">
      {sortedDays.map((dateKey) => {
        const dayPosts = postsByDay[dateKey];
        const date = new Date(dateKey);
        return (
          <div key={dateKey}>
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-sm font-semibold text-muted-foreground bg-background py-1 whitespace-nowrap">
                {date.toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </h3>
              <div className="flex-1 h-px bg-border" />
            </div>
            <div className="space-y-2">
              {dayPosts.map((post) => (
                <div
                  key={post.id}
                  className={`rounded-lg px-4 py-3 cursor-pointer hover:opacity-80 transition-opacity ${post.status === "published" ? "opacity-60" : ""}`}
                  style={{
                    backgroundColor: isDarkMode
                      ? darkenColor(
                          post.categoryColor ||
                            (post.status === "generating"
                              ? "#f59e0b"
                              : "#10b981"),
                          0.7,
                        )
                      : lightenColor(
                          post.categoryColor ||
                            (post.status === "generating"
                              ? "#f59e0b"
                              : "#10b981"),
                          0.85,
                        ),
                    color: isDarkMode
                      ? lightenColor(
                          post.categoryColor ||
                            (post.status === "generating"
                              ? "#f59e0b"
                              : "#10b981"),
                          0.7,
                        )
                      : darkenColor(
                          post.categoryColor ||
                            (post.status === "generating"
                              ? "#f59e0b"
                              : "#10b981"),
                          0.3,
                        ),
                  }}
                  onClick={() => onPostClick(post)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      {post.status === "published" && (
                        <span className="text-green-600">✓</span>
                      )}
                      <span
                        className={`font-medium truncate ${post.status !== "published" && post.scheduledDate < new Date(new Date().setHours(0, 0, 0, 0)) ? "line-through opacity-60" : ""}`}
                      >
                        {post.status === "generating"
                          ? "Generating..."
                          : post.title}
                      </span>
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPostToDelete(post);
                      }}
                      size="icon"
                      variant="outline"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {post.content && post.status !== "generating" && (
                    <p className="text-sm mt-1 line-clamp-2 opacity-80">
                      {post.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={!!postToDelete}
        onOpenChange={(open) => !open && setPostToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete post</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this post? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (postToDelete) {
                  onDeletePost(postToDelete);
                  setPostToDelete(null);
                }
              }}
              className="bg-destructive dark:bg-destructive/60 hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Calendar View Content Component - handles Month/Week/Agenda views
function CalendarViewContent({
  scheduledPosts,
  isDarkMode,
  calendarRef,
  postRefs,
  isDragging,
  selectedPostIds,
  setIsDraggingPost,
  handleMouseDown,
  handleMouseMove,
  handleMouseUp,
  handlePostClick,
  handleDeletePost,
  handleTogglePostSelection,
  handlePostDrop,
  onDayClick,
  dragStart,
  dragEnd,
  heatmapData,
  heatmapEnabled,
}: {
  scheduledPosts: ScheduledPost[];
  isDarkMode: boolean;
  calendarRef: React.RefObject<HTMLDivElement | null>;
  postRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  isDragging: boolean;
  selectedPostIds: Set<string>;
  setIsDraggingPost: (value: boolean) => void;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleMouseMove: (e: React.MouseEvent) => void;
  handleMouseUp: () => void;
  handlePostClick: (post: ScheduledPost) => void;
  handleDeletePost: (post: ScheduledPost) => void;
  handleTogglePostSelection: (postId: string) => void;
  handlePostDrop: (day: number, date: Date, dataTransfer: DataTransfer) => void;
  onDayClick: (date: Date) => void;
  dragStart: { x: number; y: number } | null;
  dragEnd: { x: number; y: number } | null;
  heatmapData?: Map<string, HeatmapCell> | null;
  heatmapEnabled?: boolean;
}) {
  const [viewMode] = useCalendarViewMode();

  // Use useSyncExternalStore to detect client mount without triggering lint warning
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) {
    return <div className="flex-1 min-h-0" />;
  }

  const renderPostCard = (post: ScheduledPost, compact = false) => (
    <div
      key={post.id}
      draggable={post.status !== "published"}
      onMouseDown={(e) => e.stopPropagation()}
      onDragStart={(e) => {
        if (post.status === "published") {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", post.id);
        e.dataTransfer.effectAllowed = "move";
        setIsDraggingPost(true);
      }}
      onDragEnd={() => setIsDraggingPost(false)}
      ref={(el) => {
        if (el) postRefs.current.set(post.id, el);
        else postRefs.current.delete(post.id);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (isDragging) return;
        if (e.shiftKey || selectedPostIds.size > 0) {
          handleTogglePostSelection(post.id);
        } else {
          handlePostClick(post);
        }
      }}
      className={`cursor-pointer ${post.status !== "published" ? "active:cursor-grabbing" : ""} ${selectedPostIds.has(post.id) ? "ring-2 ring-primary rounded" : ""}`}
    >
      <CalendarItem
        className={`rounded px-2 py-1 text-xs ${post.status === "published" ? "opacity-60" : ""} ${compact ? "py-0.5" : ""}`}
        style={{
          backgroundColor: isDarkMode
            ? darkenColor(
                post.categoryColor ||
                  (post.status === "generating" ? "#f59e0b" : "#10b981"),
                0.7,
              )
            : lightenColor(
                post.categoryColor ||
                  (post.status === "generating" ? "#f59e0b" : "#10b981"),
                0.85,
              ),
          color: isDarkMode
            ? lightenColor(
                post.categoryColor ||
                  (post.status === "generating" ? "#f59e0b" : "#10b981"),
                0.6,
              )
            : darkenColor(
                post.categoryColor ||
                  (post.status === "generating" ? "#f59e0b" : "#10b981"),
                0.3,
              ),
        }}
      >
        {post.status === "published" && (
          <span className="text-green-600">✓</span>
        )}
        <span
          className={`truncate font-medium ${post.status !== "published" && post.scheduledDate < new Date(new Date().setHours(0, 0, 0, 0)) ? "line-through opacity-60" : ""}`}
        >
          {compact &&
            `${post.scheduledDate.getHours().toString().padStart(2, "0")}:${post.scheduledDate.getMinutes().toString().padStart(2, "0")} `}
          {post.status === "generating" ? "Generating..." : post.title}
        </span>
        {post.fromAgent && (
          <Bot className="h-3 w-3 shrink-0 ml-auto opacity-60" />
        )}
      </CalendarItem>
    </div>
  );

  if (viewMode === "agenda") {
    return (
      <ListView
        posts={scheduledPosts}
        onPostClick={handlePostClick}
        onDeletePost={handleDeletePost}
        isDarkMode={isDarkMode}
      />
    );
  }

  if (viewMode === "week") {
    return (
      <CalendarWeekBody
        items={scheduledPosts}
        getItemDate={(post) => post.scheduledDate}
        onTimeSlotClick={onDayClick}
        onTimeSlotDrop={(date, dataTransfer) => {
          handlePostDrop(date.getDate(), date, dataTransfer);
        }}
        renderItem={(post) => renderPostCard(post, true)}
        heatmapData={heatmapEnabled && heatmapData ? heatmapData : undefined}
        heatmapEnabled={heatmapEnabled}
      />
    );
  }

  // Month view (default)
  return (
    <>
      <CalendarHeader />
      <div
        ref={calendarRef}
        className="flex-1 min-h-0 relative select-none flex flex-col overflow-y-auto"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <CalendarBody
          items={scheduledPosts}
          getItemDate={(post) => post.scheduledDate}
          onDayDrop={handlePostDrop}
          onDayClick={onDayClick}
          renderItems={(posts) => (
            <div className="flex flex-col gap-1">
              {posts.slice(0, 3).map((post) => renderPostCard(post))}
              {posts.length > 3 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      className="block text-muted-foreground text-xs hover:text-foreground cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      +{posts.length - 3} more
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64 p-2">
                    <div className="font-medium text-sm mb-2">
                      {posts[0]?.scheduledDate.toLocaleDateString("en-US", {
                        weekday: "short",
                        day: "numeric",
                      })}
                    </div>
                    <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                      {posts.map((post) => renderPostCard(post))}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          )}
        />
        {/* Selection rectangle overlay */}
        {isDragging && dragStart && dragEnd && (
          <div
            className="absolute border-2 border-primary bg-primary/10 pointer-events-none z-50"
            style={{
              left: Math.min(dragStart.x, dragEnd.x),
              top: Math.min(dragStart.y, dragEnd.y),
              width: Math.abs(dragEnd.x - dragStart.x),
              height: Math.abs(dragEnd.y - dragStart.y),
            }}
          />
        )}
      </div>
    </>
  );
}

export function CategoriesPageClient({
  initialCategories,
  globalKeywords,
  dailyPostsGoal = 2,
  defaultToneOfVoice = "professional",
  initialScheduledPosts = [],
  schedulingStartTime: initialStartTime,
  schedulingTimeGap: initialTimeGap,
  twitterCharacterLimit,
  allowHeatmap = false,
  monthlyPostCount: initialMonthlyPostCount,
  maxPostsPerMonth,
}: CategoriesPageClientProps) {
  const advancedOnboarding = useAdvancedOnboarding();
  const calendarTarget = useAdvancedOnboardingTarget("content-machine-calendar");
  const { resolvedTheme } = useTheme();
  const isDarkMode = resolvedTheme === "dark";
  const [categories] = useState(initialCategories);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [singlePostDialogOpen, setSinglePostDialogOpen] = useState(false);
  const [singlePostDate, setSinglePostDate] = useState<Date>(new Date());
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPost[]>(() =>
    // Convert scheduledDate strings back to Date objects (Next.js serializes Dates as strings)
    initialScheduledPosts.map((post) => ({
      ...post,
      scheduledDate:
        post.scheduledDate instanceof Date
          ? post.scheduledDate
          : new Date(post.scheduledDate),
    })),
  );
  const [monthlyPostCount, setMonthlyPostCount] = useState(
    initialMonthlyPostCount,
  );
  const [selectedPost, setSelectedPost] = useState<ScheduledPost | null>(null);
  const [postEditDialogOpen, setPostEditDialogOpen] = useState(false);
  const [selectedPostIds, setSelectedPostIds] = useState<Set<string>>(
    new Set(),
  );
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [heatmapData, setHeatmapData] = useState<Map<
    string,
    HeatmapCell
  > | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [timeConflictDialogOpen, setTimeConflictDialogOpen] = useState(false);
  const [conflictData, setConflictData] = useState<{
    postId: string;
    targetDate: Date;
    conflictingPost: ScheduledPost;
    newTime: string;
  } | null>(null);
  const pendingScheduledPostCount = scheduledPosts.filter(
    (post) => post.status === "generating",
  ).length;
  const remainingPostCapacity = Math.max(
    maxPostsPerMonth - monthlyPostCount - pendingScheduledPostCount,
    0,
  );
  const getPostCapacityMessage = useCallback(
    (requestedCount: number) => {
      if (remainingPostCapacity <= 0) {
        return "You've reached your monthly post limit. Pending scheduled posts already reserve your remaining quota.";
      }

      const slotLabel = remainingPostCapacity === 1 ? "slot" : "slots";
      return `This request needs ${requestedCount} post generation ${requestedCount === 1 ? "slot" : "slots"}, but you only have ${remainingPostCapacity} ${slotLabel} remaining this month after accounting for pending scheduled posts.`;
    },
    [remainingPostCapacity],
  );

  // Fetch heatmap data when toggled on (cached — only fetched once)
  const fetchHeatmapData = useCallback(async () => {
    if (heatmapData) return; // already cached
    try {
      const res = await fetch("/api/posts/heatmap-data");
      if (!res.ok) return;
      const data = await res.json();
      const map = new Map<string, HeatmapCell>();
      for (const cell of data.cells || []) {
        map.set(`${cell.day}-${cell.hour}`, {
          avg: cell.avgImpressions,
          count: cell.postCount,
        });
      }
      setHeatmapData(map);
    } catch (e) {
      console.error("Failed to fetch heatmap data:", e);
    }
  }, [heatmapData]);

  const handleToggleHeatmap = useCallback(() => {
    const next = !heatmapEnabled;
    setHeatmapEnabled(next);
    if (next) fetchHeatmapData();
  }, [heatmapEnabled, fetchHeatmapData]);

  // Scheduling preferences from backend
  const [schedulingStartTime, setSchedulingStartTime] =
    useState(initialStartTime);
  const [schedulingTimeGap, setSchedulingTimeGap] = useState(initialTimeGap);

  // Update scheduling preferences on the backend
  const updateSchedulingPrefs = async (startTime: string, timeGap: number) => {
    const previousStartTime = schedulingStartTime;
    const previousTimeGap = schedulingTimeGap;

    setSchedulingStartTime(startTime);
    setSchedulingTimeGap(timeGap);

    try {
      const response = await fetch("/api/user/scheduling-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startTime, timeGap }),
      });

      if (!response.ok) {
        throw new Error("Failed to save preferences");
      }

      toast.success("Scheduling preferences updated");
    } catch (error) {
      console.error("Failed to update scheduling preferences:", error);
      toast.error("Failed to save scheduling preferences");
      // Rollback state on error
      setSchedulingStartTime(previousStartTime);
      setSchedulingTimeGap(previousTimeGap);
    }
  };

  // Drag selection state
  const [isDragging, setIsDragging] = useState(false);
  const [isDraggingPost, setIsDraggingPost] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const postRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const supabase = createClient();

  // Subscribe to Supabase Realtime for live post updates
  useEffect(() => {
    const channel = supabase
      .channel("generated_posts_changes")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "generated_posts",
        },
        (payload) => {
          const updated = payload.new as {
            id: string;
            title: string;
            content: string;
            status: string;
            image_url?: string | null;
            image_source?: "ai" | "user" | null;
            content_regeneration_count?: number | null;
            ai_image_generation_count?: number | null;
            ai_edit_count?: number | null;
          };

          // Update the post in state if it exists
          let shouldIncrementMonthlyUsage = false;
          setScheduledPosts((prev) =>
            prev.map((post) => {
              if (post.id !== updated.id) {
                return post;
              }

              const nextStatus =
                updated.status === "failed"
                  ? ("failed" as const)
                  : updated.title
                    ? ("generated" as const)
                    : post.status;
              if (post.status === "generating" && nextStatus === "generated") {
                shouldIncrementMonthlyUsage = true;
              }

              return {
                ...post,
                title:
                  updated.status === "failed"
                    ? "Failed to generate"
                    : updated.title || post.title,
                content: updated.content || post.content,
                imageUrl:
                  updated.image_url !== undefined
                    ? updated.image_url
                    : post.imageUrl,
                imageSource:
                  updated.image_source !== undefined
                    ? updated.image_source
                    : post.imageSource,
                contentRegenerationCount:
                  updated.content_regeneration_count ??
                  post.contentRegenerationCount,
                aiImageGenerationCount:
                  updated.ai_image_generation_count ??
                  post.aiImageGenerationCount,
                aiEditCount: updated.ai_edit_count ?? post.aiEditCount,
                status: nextStatus,
              };
            }),
          );
          if (shouldIncrementMonthlyUsage) {
            setMonthlyPostCount((count) => count + 1);
          }
          setSelectedPost((prev) =>
            prev?.id === updated.id
              ? {
                  ...prev,
                  title:
                    updated.status === "failed"
                      ? "Failed to generate"
                      : updated.title || prev.title,
                  content: updated.content || prev.content,
                  imageUrl:
                    updated.image_url !== undefined
                      ? updated.image_url
                      : prev.imageUrl,
                  imageSource:
                    updated.image_source !== undefined
                      ? updated.image_source
                      : prev.imageSource,
                  contentRegenerationCount:
                    updated.content_regeneration_count ??
                    prev.contentRegenerationCount,
                  aiImageGenerationCount:
                    updated.ai_image_generation_count ??
                    prev.aiImageGenerationCount,
                  aiEditCount: updated.ai_edit_count ?? prev.aiEditCount,
                  status:
                    updated.status === "failed"
                      ? "failed"
                      : updated.title
                        ? "generated"
                        : prev.status,
                }
              : prev,
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const handleSchedulePosts = async (params: {
    dateRange: "date" | "week" | "month";
    specificDate: Date | null;
    categories: CategoryDistribution[];
    totalPosts: number;
    postsPerDay: number;
    days: number;
    startTime: string;
    timeGapMinutes: number;
    voiceStyle?: VoiceStyle;
    authorUsername?: string;
  }) => {
    console.log("handleSchedulePosts called with params:", {
      dateRange: params.dateRange,
      totalPosts: params.totalPosts,
      postsPerDay: params.postsPerDay,
      days: params.days,
      categoriesCount: params.categories.length,
      categories: params.categories.map((c) => ({
        name: c.categoryName,
        percentage: c.percentage,
      })),
    });
    if (remainingPostCapacity <= 0) {
      toast.error(getPostCapacityMessage(1));
      return;
    }

    const startDate = params.specificDate || new Date();
    console.log("startDate:", startDate);
    const postsToCreate: ScheduledPost[] = [];

    // Parse start time (default to 10:00 if parsing fails)
    const timeParts = params.startTime.split(":").map(Number);
    const defaultStartHour = timeParts[0] ?? 10;
    const defaultStartMinute = timeParts[1] ?? 0;

    // Check if today is past the default start time - if so, use next hour from now for today only
    const now = new Date();
    const isToday = (date: Date) =>
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();

    const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();
    const defaultStartMinutes = defaultStartHour * 60 + defaultStartMinute;
    const isPastDefaultStart = currentTimeMinutes >= defaultStartMinutes;

    // Calculate today's adjusted start time (next full hour from now)
    const todayStartHour = isPastDefaultStart
      ? now.getHours() + 1
      : defaultStartHour;
    const todayStartMinute = isPastDefaultStart ? 0 : defaultStartMinute;

    // Helper to get start hour/minute for a given date
    const getStartTimeForDate = (date: Date) => {
      if (isToday(date) && isPastDefaultStart) {
        return { hour: todayStartHour, minute: todayStartMinute };
      }
      return { hour: defaultStartHour, minute: defaultStartMinute };
    };

    // Calculate posts per category
    const postsByCategory: {
      categoryId: string;
      categoryName: string;
      categoryColor?: string | null;
      defaultToneOfVoice: string;
      count: number;
    }[] = [];
    for (const cat of params.categories) {
      const count = Math.round((cat.percentage / 100) * params.totalPosts);
      console.log(
        `Category ${cat.categoryName}: ${cat.percentage}% of ${params.totalPosts} = ${count} posts`,
      );
      if (count > 0) {
        const category = categories.find((c) => c.id === cat.categoryId);
        postsByCategory.push({
          categoryId: cat.categoryId,
          categoryName: cat.categoryName,
          categoryColor: category?.color,
          defaultToneOfVoice: category?.default_tone_of_voice || "professional",
          count,
        });
      }
    }
    console.log(
      "Total posts to create from categories:",
      postsByCategory.reduce((sum, c) => sum + c.count, 0),
    );

    // Helper to get existing posts on a specific day (including newly created ones)
    const getExistingPostsOnDay = (date: Date): Date[] => {
      const dayStart = new Date(date);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);

      // Get existing posts from state (ensure Date objects)
      const existingTimes = scheduledPosts
        .map((p) => {
          const d =
            p.scheduledDate instanceof Date
              ? p.scheduledDate
              : new Date(p.scheduledDate);
          return d;
        })
        .filter((d) => d >= dayStart && d <= dayEnd);

      // Also include posts we're creating in this batch
      const newTimes = postsToCreate
        .filter((p) => p.scheduledDate >= dayStart && p.scheduledDate <= dayEnd)
        .map((p) => p.scheduledDate);

      return [...existingTimes, ...newTimes];
    };

    // For single-date mode, calculate effective time gap to fit all posts
    let effectiveTimeGap = params.timeGapMinutes;
    if (params.dateRange === "date") {
      const { hour: startHour, minute: startMinute } =
        getStartTimeForDate(startDate);
      const startMinutes = startHour * 60 + startMinute;
      const endMinutes = 23 * 60 + 59; // 23:59
      const availableMinutes = endMinutes - startMinutes;
      const postsToFit = params.totalPosts;

      // Calculate max gap that fits all posts (need postsToFit-1 gaps)
      if (postsToFit > 1) {
        const maxGapForAllPosts = Math.floor(
          availableMinutes / (postsToFit - 1),
        );
        if (effectiveTimeGap > maxGapForAllPosts) {
          effectiveTimeGap = Math.max(30, maxGapForAllPosts); // Minimum 30 min gap
          console.log(
            `[single-date] Reduced time gap from ${params.timeGapMinutes} to ${effectiveTimeGap} to fit ${postsToFit} posts`,
          );
        }
      }
    }

    // Distribute posts across days with interleaved categories
    let postIndex = 0;
    let currentCategoryIndex = 0;
    let currentDay = 0;
    let currentDate = addDays(startDate, currentDay);
    let postsCreatedToday = 0; // Track posts CREATED in this batch, not total existing
    let shouldStop = false;

    while (
      postIndex < params.totalPosts &&
      currentDay < params.days * 10 &&
      !shouldStop
    ) {
      // Check if we've created enough posts for this day, move to next day (but not for single date mode)
      if (postsCreatedToday >= params.postsPerDay) {
        if (params.dateRange === "date") {
          // Single date mode - stop scheduling, don't overflow to next day
          break;
        }
        currentDay++;
        currentDate = addDays(startDate, currentDay);
        postsCreatedToday = 0; // Reset for new day
      }

      // Find next category with remaining posts (round-robin)
      let foundCategory = false;
      let attempts = 0;

      while (attempts < postsByCategory.length) {
        const catIdx = currentCategoryIndex % postsByCategory.length;
        if (postsByCategory[catIdx].count > 0) {
          const cat = postsByCategory[catIdx];

          // Get existing posts on this day to determine base time
          const existingTimesOnDay = getExistingPostsOnDay(currentDate);

          let scheduledDateTime: Date;

          if (existingTimesOnDay.length === 0) {
            // No existing posts, start at the configured start time (adjusted for today if needed)
            const { hour, minute } = getStartTimeForDate(currentDate);
            scheduledDateTime = new Date(
              currentDate.getFullYear(),
              currentDate.getMonth(),
              currentDate.getDate(),
              hour,
              minute,
              0,
              0,
            );
          } else {
            // Find latest post time and add time gap
            const latestTime = new Date(
              Math.max(...existingTimesOnDay.map((d) => d.getTime())),
            );

            // Check if adding time gap would overflow past 23:59 or into next day
            const latestHour = latestTime.getHours();
            const latestMinute = latestTime.getMinutes();
            const newTotalMinutes =
              latestHour * 60 + latestMinute + effectiveTimeGap;

            if (newTotalMinutes > 23 * 60 + 59) {
              console.log(
                `Time overflow: latestTime=${latestHour}:${latestMinute}, gap=${effectiveTimeGap}, newTotal=${newTotalMinutes} > 1439`,
              );
              if (params.dateRange === "date") {
                // Single date mode - stop scheduling, don't overflow to next day
                console.log(
                  "Stopping due to time overflow in single-date mode",
                );
                shouldStop = true;
                break;
              }
              // Would overflow past 23:59, move to next day at start time
              currentDay++;
              currentDate = addDays(startDate, currentDay);
              postsCreatedToday = 0; // Reset for new day
              // Create fresh date for next day at start time (use default for future days)
              const { hour, minute } = getStartTimeForDate(currentDate);
              scheduledDateTime = new Date(
                currentDate.getFullYear(),
                currentDate.getMonth(),
                currentDate.getDate(),
                hour,
                minute,
                0,
                0,
              );
            } else {
              scheduledDateTime = new Date(latestTime);
              scheduledDateTime.setMinutes(
                scheduledDateTime.getMinutes() + effectiveTimeGap,
              );
            }
          }

          // Use provided voiceStyle (single category) or category's default (multiple categories)
          const voiceStyleId = params.voiceStyle?.id || cat.defaultToneOfVoice;

          postsToCreate.push({
            id: `scheduled-${Date.now()}-${postIndex}`,
            title: "Generating...",
            content: "",
            categoryId: cat.categoryId,
            categoryName: cat.categoryName,
            categoryColor: cat.categoryColor,
            scheduledDate: scheduledDateTime,
            status: "generating",
            voiceStyleId,
            authorUsername: params.authorUsername || null,
            contentRegenerationCount: 0,
            aiImageGenerationCount: 0,
            aiEditCount: 0,
          });
          postsByCategory[catIdx].count--;
          currentCategoryIndex++;
          postIndex++;
          postsCreatedToday++;
          foundCategory = true;
          break;
        }
        currentCategoryIndex++;
        attempts++;
      }

      // Only move to next day if no category found (all posts scheduled)
      // Time overflow is already handled above when checking >= 23:00
      if (!foundCategory) {
        console.log("Breaking: no category found with remaining posts");
        break;
      }
    }

    console.log(
      `Loop ended: created ${postsToCreate.length} posts, postIndex=${postIndex}, shouldStop=${shouldStop}`,
    );

    if (postsToCreate.length > remainingPostCapacity) {
      toast.error(getPostCapacityMessage(postsToCreate.length));
      return;
    }

    // Check if any posts were created
    if (postsToCreate.length === 0) {
      if (params.dateRange === "date") {
        toast.error(
          "No posts could be scheduled - the selected date may already be full or have no available time slots",
        );
      } else {
        toast.error("No posts could be scheduled");
      }
      return;
    }

    // Validate all posts have valid dates
    const invalidPosts = postsToCreate.filter(
      (p) => !p.scheduledDate || !(p.scheduledDate instanceof Date),
    );
    if (invalidPosts.length > 0) {
      console.error("Invalid posts found:", invalidPosts);
      toast.error("Failed to schedule posts - invalid date");
      return;
    }

    // First, save placeholder posts to database immediately
    const postsPayload = postsToCreate.map((p) => ({
      categoryId: p.categoryId,
      categoryName: p.categoryName,
      scheduledDate: p.scheduledDate.toISOString(),
    }));

    try {
      // Calculate date range for schedule run metadata
      const scheduledDates = postsToCreate.map((p) => p.scheduledDate);
      const dateRangeStart =
        scheduledDates.length > 0
          ? new Date(Math.min(...scheduledDates.map((d) => d.getTime())))
          : null;
      const dateRangeEnd =
        scheduledDates.length > 0
          ? new Date(Math.max(...scheduledDates.map((d) => d.getTime())))
          : null;

      const scheduleResponse = await fetch("/api/posts/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          posts: postsPayload,
          scheduleRunMetadata: {
            dateRangeStart: dateRangeStart?.toISOString().split("T")[0],
            dateRangeEnd: dateRangeEnd?.toISOString().split("T")[0],
            categories: params.categories.map((c) => c.categoryName),
            startTime: params.startTime,
            timeGap: params.timeGapMinutes,
            postsPerDay: params.postsPerDay,
            voiceStyleId: params.voiceStyle?.id,
            voiceStylePrompt: params.voiceStyle?.prompt,
            authorUsername: params.authorUsername,
          },
        }),
      });

      if (!scheduleResponse.ok) {
        const errorData = await scheduleResponse.json().catch(() => ({}));
        console.error(
          "Schedule API error:",
          scheduleResponse.status,
          errorData,
        );
        throw new Error(errorData.error || "Failed to save posts");
      }

      const { posts: savedPosts } = await scheduleResponse.json();

      // Update postsToCreate with real IDs from database
      const postsWithIds = postsToCreate.map((p, i) => ({
        ...p,
        id: savedPosts[i]?.id || p.id,
      }));

      // Add posts to state with real IDs
      setScheduledPosts((prev) => [...prev, ...postsWithIds]);
      toast.success(`Scheduled ${postsToCreate.length} posts`);

      // Background job is triggered by the schedule API - no client-side generation needed
    } catch (error) {
      console.error("Failed to schedule posts:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to schedule posts",
      );
    }
  };

  const handleScheduleSinglePost = async (params: {
    date: Date;
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    voiceStyleId?: string;
    postDescription?: string;
    authorUsername?: string;
  }) => {
    if (remainingPostCapacity <= 0) {
      toast.error(getPostCapacityMessage(1));
      return;
    }

    // Check if this is from week view (has specific hour set) vs monthly view (midnight)
    const isWeekViewClick =
      params.date.getHours() > 0 || params.date.getMinutes() > 0;

    let scheduledDateTime: Date;

    if (isWeekViewClick) {
      // Week view: use exact clicked time slot, no overflow logic
      scheduledDateTime = new Date(params.date);
    } else {
      // Monthly view or date scheduling: use overflow logic
      // Get existing posts on the same day
      const postsOnSameDay = scheduledPosts
        .map((p) => ({
          ...p,
          scheduledDate:
            p.scheduledDate instanceof Date
              ? p.scheduledDate
              : new Date(p.scheduledDate),
        }))
        .filter((p) => {
          return (
            p.scheduledDate.getFullYear() === params.date.getFullYear() &&
            p.scheduledDate.getMonth() === params.date.getMonth() &&
            p.scheduledDate.getDate() === params.date.getDate()
          );
        });

      // Parse start time (default to 10:00)
      const timeParts = schedulingStartTime.split(":").map(Number);
      const defaultStartHour = timeParts[0] ?? 10;
      const defaultStartMinute = timeParts[1] ?? 0;

      // Check if scheduling for today and past default start time
      const now = new Date();
      const isToday =
        params.date.getFullYear() === now.getFullYear() &&
        params.date.getMonth() === now.getMonth() &&
        params.date.getDate() === now.getDate();

      const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();
      const defaultStartMinutes = defaultStartHour * 60 + defaultStartMinute;
      const isPastDefaultStart = currentTimeMinutes >= defaultStartMinutes;

      // For today, if past default start, use next hour from now
      const startHour =
        isToday && isPastDefaultStart ? now.getHours() + 1 : defaultStartHour;
      const startMinute =
        isToday && isPastDefaultStart ? 0 : defaultStartMinute;

      let targetDate = params.date;

      if (postsOnSameDay.length === 0) {
        // No existing posts, start at configured start time (adjusted for today if needed)
        scheduledDateTime = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate(),
          startHour,
          startMinute,
          0,
          0,
        );
      } else {
        // Find latest post time
        const latestTime = new Date(
          Math.max(...postsOnSameDay.map((p) => p.scheduledDate.getTime())),
        );
        const latestHour = latestTime.getHours();
        const latestMinute = latestTime.getMinutes();
        const newTotalMinutes =
          latestHour * 60 + latestMinute + schedulingTimeGap;

        if (newTotalMinutes >= 23 * 60) {
          // Would overflow past 23:00, move to next day
          targetDate = addDays(params.date, 1);

          // Check for existing posts on the next day
          const postsOnNextDay = scheduledPosts
            .filter((p) => p.status !== "published")
            .filter((p) => {
              return (
                p.scheduledDate.getFullYear() === targetDate.getFullYear() &&
                p.scheduledDate.getMonth() === targetDate.getMonth() &&
                p.scheduledDate.getDate() === targetDate.getDate()
              );
            });

          if (postsOnNextDay.length === 0) {
            // No existing posts on next day, use default start time
            scheduledDateTime = new Date(
              targetDate.getFullYear(),
              targetDate.getMonth(),
              targetDate.getDate(),
              defaultStartHour,
              defaultStartMinute,
              0,
              0,
            );
          } else {
            // Find latest post on next day and add time gap
            const latestNextDay = new Date(
              Math.max(...postsOnNextDay.map((p) => p.scheduledDate.getTime())),
            );
            const nextDayMinutes =
              latestNextDay.getHours() * 60 +
              latestNextDay.getMinutes() +
              schedulingTimeGap;
            scheduledDateTime = new Date(
              targetDate.getFullYear(),
              targetDate.getMonth(),
              targetDate.getDate(),
              Math.floor(nextDayMinutes / 60),
              nextDayMinutes % 60,
              0,
              0,
            );
          }
        } else {
          // Add time gap to latest post
          scheduledDateTime = new Date(
            targetDate.getFullYear(),
            targetDate.getMonth(),
            targetDate.getDate(),
            Math.floor(newTotalMinutes / 60),
            newTotalMinutes % 60,
            0,
            0,
          );
        }
      }
    }

    const postToCreate: ScheduledPost = {
      id: `scheduled-${Date.now()}`,
      title: "Generating...",
      content: "",
      categoryId: params.categoryId,
      categoryName: params.categoryName,
      categoryColor: params.categoryColor,
      scheduledDate: scheduledDateTime,
      status: "generating",
      voiceStyleId: params.voiceStyleId,
      contentRegenerationCount: 0,
      aiImageGenerationCount: 0,
      aiEditCount: 0,
    };

    try {
      const dateStr = scheduledDateTime.toISOString().split("T")[0];
      const scheduleResponse = await fetch("/api/posts/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          posts: [
            {
              categoryId: params.categoryId,
              categoryName: params.categoryName,
              scheduledDate: scheduledDateTime.toISOString(),
              voiceStyleId: params.voiceStyleId,
              postDescription: params.postDescription,
              authorUsername: params.authorUsername,
            },
          ],
          scheduleRunMetadata: {
            dateRangeStart: dateStr,
            dateRangeEnd: dateStr,
            categories: [params.categoryName],
            startTime: scheduledDateTime.toTimeString().slice(0, 5),
            timeGap: schedulingTimeGap,
            postsPerDay: 1,
            voiceStyleId: params.voiceStyleId,
            authorUsername: params.authorUsername,
          },
        }),
      });

      if (!scheduleResponse.ok) {
        const errorData = await scheduleResponse.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to save post");
      }

      const { posts: savedPosts } = await scheduleResponse.json();

      const postWithId = {
        ...postToCreate,
        id: savedPosts[0]?.id || postToCreate.id,
      };

      setScheduledPosts((prev) => [...prev, postWithId]);
      toast.success("Post scheduled");
    } catch (error) {
      console.error("Failed to schedule post:", error);
      toast.error("Failed to schedule post");
    }
  };

  const handlePostClick = (post: ScheduledPost) => {
    if (post.status === "generating") return;
    setSelectedPost(post);
    setPostEditDialogOpen(true);
  };

  const handleSavePost = async (updatedPost: ScheduledPost) => {
    setScheduledPosts((prev) =>
      prev.map((p) => (p.id === updatedPost.id ? updatedPost : p)),
    );

    await supabase
      .from("generated_posts")
      .update({
        title: updatedPost.title,
        content: updatedPost.content,
        scheduled_date: updatedPost.scheduledDate.toISOString(),
        autoposting_enabled: updatedPost.autopostingEnabled,
      })
      .eq("id", updatedPost.id);

    toast.success("Post saved!");
  };

  const handleDeletePost = async (post: ScheduledPost) => {
    setScheduledPosts((prev) => prev.filter((p) => p.id !== post.id));
    toast.success("Post deleted");

    // Delete from database
    const supabase = createClient();
    await supabase.from("generated_posts").delete().eq("id", post.id);
  };

  const handleTogglePostSelection = (postId: string) => {
    setSelectedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const idsToDelete = Array.from(selectedPostIds);
    setScheduledPosts((prev) => prev.filter((p) => !selectedPostIds.has(p.id)));
    setSelectedPostIds(new Set());
    setDeleteConfirmOpen(false);
    toast.success(`Deleted ${idsToDelete.length} posts`);

    // Delete from database
    const supabase = createClient();
    await supabase.from("generated_posts").delete().in("id", idsToDelete);
  };

  const handleClearSelection = () => {
    setSelectedPostIds(new Set());
  };

  // Handle post drag and drop to new date
  const handlePostDrop = async (
    _day: number,
    date: Date,
    dataTransfer: DataTransfer,
  ) => {
    const postId = dataTransfer.getData("text/plain");
    if (!postId) return;

    const post = scheduledPosts.find((p) => p.id === postId);
    if (!post) return;

    // Check if target date is before today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);

    if (targetDate < today) {
      toast.error("Cannot schedule posts in the past");
      return;
    }

    // Check if this is from week view (has specific hour set) vs monthly view (midnight)
    const isWeekViewDrop = date.getHours() > 0 || date.getMinutes() > 0;

    let newDate: Date;
    if (isWeekViewDrop) {
      // Week view: use the exact time from the dropped slot
      newDate = new Date(date);
    } else {
      // Monthly view: preserve time from original date, only change the date part
      newDate = new Date(date);
      const originalDate = new Date(post.scheduledDate);
      newDate.setHours(
        originalDate.getHours(),
        originalDate.getMinutes(),
        originalDate.getSeconds(),
        originalDate.getMilliseconds(),
      );
    }

    // Check for time conflict - find posts at the exact same time on the target date
    const conflictingPost = scheduledPosts.find((p) => {
      if (p.id === postId) return false; // Skip the post being moved
      const pDate = new Date(p.scheduledDate);
      return (
        pDate.getFullYear() === newDate.getFullYear() &&
        pDate.getMonth() === newDate.getMonth() &&
        pDate.getDate() === newDate.getDate() &&
        pDate.getHours() === newDate.getHours() &&
        pDate.getMinutes() === newDate.getMinutes()
      );
    });

    if (conflictingPost) {
      // Show conflict dialog
      const currentTime = `${String(newDate.getHours()).padStart(2, "0")}:${String(newDate.getMinutes()).padStart(2, "0")}`;
      setConflictData({
        postId,
        targetDate: newDate,
        conflictingPost,
        newTime: currentTime,
      });
      setTimeConflictDialogOpen(true);
      return;
    }

    // No conflict - proceed with the move
    await movePostToDate(postId, newDate);
  };

  // Helper function to move post to a new date
  const movePostToDate = async (postId: string, newDate: Date) => {
    // Update local state
    setScheduledPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, scheduledDate: newDate } : p)),
    );

    // Update database - use ISO string to preserve time for week view drops
    const supabase = createClient();
    await supabase
      .from("generated_posts")
      .update({ scheduled_date: newDate.toISOString() })
      .eq("id", postId);
  };

  // Handle conflict resolution - move post with new time
  const handleConflictResolve = async () => {
    if (!conflictData) return;

    const [hours, minutes] = conflictData.newTime.split(":").map(Number);
    const newDate = new Date(conflictData.targetDate);
    newDate.setHours(hours, minutes, 0, 0);

    // Check if the new time still conflicts
    const stillConflicts = scheduledPosts.some((p) => {
      if (p.id === conflictData.postId) return false;
      const pDate = new Date(p.scheduledDate);
      return (
        pDate.getFullYear() === newDate.getFullYear() &&
        pDate.getMonth() === newDate.getMonth() &&
        pDate.getDate() === newDate.getDate() &&
        pDate.getHours() === newDate.getHours() &&
        pDate.getMinutes() === newDate.getMinutes()
      );
    });

    if (stillConflicts) {
      toast.error("Selected time still conflicts with another post");
      return;
    }

    await movePostToDate(conflictData.postId, newDate);
    setTimeConflictDialogOpen(false);
    setConflictData(null);
    toast.success("Post moved successfully");
  };

  // Drag selection handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return; // Only left click
      if (isDraggingPost) return; // Don't start selection while dragging a post
      const rect = calendarRef.current?.getBoundingClientRect();
      if (!rect) return;

      setDragStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      setDragEnd({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      setIsDragging(true);
    },
    [isDraggingPost],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging || !calendarRef.current) return;
      const rect = calendarRef.current.getBoundingClientRect();
      setDragEnd({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    },
    [isDragging],
  );

  const handleMouseUp = useCallback(() => {
    setIsDraggingPost(false);

    if (!isDragging || !dragStart || !dragEnd || !calendarRef.current) {
      setIsDragging(false);
      setDragStart(null);
      setDragEnd(null);
      return;
    }

    // Calculate selection rectangle
    const selectionRect = {
      left: Math.min(dragStart.x, dragEnd.x),
      right: Math.max(dragStart.x, dragEnd.x),
      top: Math.min(dragStart.y, dragEnd.y),
      bottom: Math.max(dragStart.y, dragEnd.y),
    };

    // Only select if dragged more than 10px
    if (
      selectionRect.right - selectionRect.left > 10 ||
      selectionRect.bottom - selectionRect.top > 10
    ) {
      const containerRect = calendarRef.current.getBoundingClientRect();
      const newSelected = new Set<string>();

      postRefs.current.forEach((element, postId) => {
        const postRect = element.getBoundingClientRect();
        const relativeRect = {
          left: postRect.left - containerRect.left,
          right: postRect.right - containerRect.left,
          top: postRect.top - containerRect.top,
          bottom: postRect.bottom - containerRect.top,
        };

        // Check if rectangles intersect
        if (
          relativeRect.left < selectionRect.right &&
          relativeRect.right > selectionRect.left &&
          relativeRect.top < selectionRect.bottom &&
          relativeRect.bottom > selectionRect.top
        ) {
          newSelected.add(postId);
        }
      });

      if (newSelected.size > 0) {
        // Group selected posts by day to check if all visible posts in a day are selected
        const postsByDay = new Map<string, string[]>();
        scheduledPosts.forEach((post) => {
          const dayKey = post.scheduledDate.toDateString();
          if (!postsByDay.has(dayKey)) {
            postsByDay.set(dayKey, []);
          }
          postsByDay.get(dayKey)!.push(post.id);
        });

        // For each day, if all visible posts (first 2) are selected, select all posts for that day
        const expandedSelection = new Set(newSelected);
        postsByDay.forEach((postIds) => {
          const visiblePosts = postIds.slice(0, 3);
          const allVisibleSelected = visiblePosts.every((id) =>
            newSelected.has(id),
          );
          if (allVisibleSelected && visiblePosts.length > 0) {
            // Select all posts for this day
            postIds.forEach((id) => expandedSelection.add(id));
          }
        });

        setSelectedPostIds((prev) => {
          const next = new Set(prev);
          expandedSelection.forEach((id) => next.add(id));
          return next;
        });
      } else {
        setSelectedPostIds(new Set());
      }
    }

    setIsDragging(false);
    setDragStart(null);
    setDragEnd(null);
  }, [isDragging, dragStart, dragEnd, scheduledPosts]);

  // Global mouse up listener
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragging) {
        handleMouseUp();
      }
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isDragging, handleMouseUp]);

  const handleRegeneratePost = async (post: ScheduledPost) => {
    if (remainingPostCapacity <= 0) {
      toast.error(getPostCapacityMessage(1));
      return;
    }

    const previousPost = post;

    setScheduledPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              status: "generating" as const,
            }
          : p,
      ),
    );
    setPostEditDialogOpen(false);

    try {
      const response = await fetch("/api/posts/generate/scheduled", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          posts: [
            {
              id: post.id,
              categoryId: post.categoryId,
              categoryName: post.categoryName,
              scheduledDate: post.scheduledDate.toISOString(),
              voiceStyleId: post.voiceStyleId || undefined,
              authorUsername: post.authorUsername || undefined,
            },
          ],
        }),
      });

      if (!response.ok) throw new Error("Failed to regenerate");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response stream");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "progress" && data.post) {
                const newTitle = data.post.title;
                const newContent = data.post.content;
                const contentRegenerationCount =
                  data.post.contentRegenerationCount ??
                  post.contentRegenerationCount ??
                  0;

                setScheduledPosts((prev) =>
                  prev.map((p) =>
                    p.id === post.id
                      ? {
                          ...p,
                          status: "generated" as const,
                          title: newTitle,
                          content: newContent,
                          contentRegenerationCount,
                        }
                      : p,
                  ),
                );
                setSelectedPost((prev) =>
                  prev?.id === post.id
                    ? {
                        ...prev,
                        status: "generated",
                        title: newTitle,
                        content: newContent,
                        contentRegenerationCount,
                      }
                    : prev,
                );
                setMonthlyPostCount((count) => count + 1);
                toast.success("Post regenerated!");
              } else if (data.type === "limit_reached") {
                throw new Error(
                  data.message || POST_CONTENT_REGEN_LIMIT_MESSAGE,
                );
              } else if (data.type === "error") {
                throw new Error(data.message || "Failed to regenerate post");
              }
            } catch (e) {
              console.error("Failed to parse SSE:", e);
              if (e instanceof Error) {
                throw e;
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Regeneration failed:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to regenerate post",
      );

      setScheduledPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...previousPost, status: "generated" as const }
            : p,
        ),
      );
      setSelectedPost((prev) =>
        prev?.id === post.id
          ? { ...previousPost, status: "generated" as const }
          : prev,
      );
    }
  };

  const handleGenerateImage = async (
    post: ScheduledPost,
    customPrompt?: string,
  ) => {
    toast.info(`Generating image for "${post.title}"...`);

    try {
      const response = await fetch("/api/posts/generate/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: post.id,
          postContent: post.content,
          prompt: "Modern, clean social media graphic",
          ...(customPrompt ? { customPrompt } : {}),
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to generate image");
      }

      const { imageUrl, aiImageGenerationCount } = await response.json();

      if (imageUrl) {
        setScheduledPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  imageUrl,
                  imageSource: "ai" as const,
                  aiImageGenerationCount:
                    aiImageGenerationCount ?? p.aiImageGenerationCount ?? 0,
                }
              : p,
          ),
        );
        setSelectedPost((prev) =>
          prev?.id === post.id
            ? {
                ...prev,
                imageUrl,
                imageSource: "ai" as const,
                aiImageGenerationCount:
                  aiImageGenerationCount ??
                  prev.aiImageGenerationCount ??
                  0,
              }
            : prev,
        );
        toast.success("Image generated!");
      } else {
        throw new Error("No image returned");
      }
    } catch (error) {
      console.error("Image generation failed:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : POST_AI_IMAGE_LIMIT_MESSAGE,
      );
    }
  };

  const handleRemoveImage = async (post: ScheduledPost) => {
    const supabase = createClient();
    await supabase
      .from("generated_posts")
      .update({ image_url: null, image_source: null })
      .eq("id", post.id);

    setScheduledPosts((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, imageUrl: null, imageSource: null } : p,
      ),
    );
    setSelectedPost((prev) =>
      prev?.id === post.id
        ? { ...prev, imageUrl: null, imageSource: null }
        : prev,
    );
  };

  const handleAttachImage = async (post: ScheduledPost, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("postId", post.id);

    const response = await fetch("/api/posts/upload-image", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) throw new Error("Failed to upload image");

    const { imageUrl } = await response.json();

    setScheduledPosts((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, imageUrl, imageSource: "user" as const } : p,
      ),
    );
    setSelectedPost((prev) =>
      prev?.id === post.id
        ? { ...prev, imageUrl, imageSource: "user" as const }
        : prev,
    );
  };

  const handlePublishPost = async (post: ScheduledPost) => {
    const postId = post.id;

    // Only update local state - the dialog already handles the API call
    // to avoid duplicate publish calls and duplicate tweets
    setScheduledPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, status: "published" as const } : p,
      ),
    );
    setSelectedPost((prev) =>
      prev?.id === postId ? { ...prev, status: "published" as const } : prev,
    );
  };

  const showEmptyState = categories.length === 0;
  const scheduleBlockedMessage =
    remainingPostCapacity <= 0 ? getPostCapacityMessage(1) : null;

  return (
    <div className="p-6 h-full flex flex-col relative">
      {/* Empty state overlay */}
      {showEmptyState && (
        <>
          <div className="absolute inset-0 rounded-sm bg-background/70 z-10" />
          <div className="absolute inset-0 z-20 flex items-center justify-center">
            <div className="text-center max-w-lg space-y-6 p-10 bg-background border rounded-xl">
              <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                <Layers className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold">
                  Create your first content topic
                </h2>
                <p className="text-muted-foreground">
                  Topics help organize your content by theme. Create a topic to
                  start scheduling posts.
                </p>
              </div>
              <Button size="lg" asChild>
                <a href="/content-sources/topics">
                  <CalendarPlus className="h-4 w-4 mr-2" />
                  Go to Topics
                </a>
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Calendar */}
      <div
        ref={calendarTarget.ref}
        className={cn(
          "flex-1 min-h-0 flex flex-col",
          calendarTarget.isActive && "relative z-[70]",
        )}
      >
        <CalendarProvider className="h-full flex-1" startDay={1}>
          <div className="flex flex-1 min-h-0">
            <CalendarSidebar
              scheduledPosts={scheduledPosts}
              onPostClick={handlePostClick}
              onScheduleClick={() => setScheduleDialogOpen(true)}
              onHistoryClick={() => setHistoryDrawerOpen(true)}
              heatmapEnabled={heatmapEnabled}
              onToggleHeatmap={handleToggleHeatmap}
              allowHeatmap={allowHeatmap}
              scheduleDisabled={remainingPostCapacity <= 0}
              scheduleDisabledMessage={scheduleBlockedMessage}
            />
            <div className="flex-1 min-h-0 flex flex-col">
          <CalendarViewContent
            scheduledPosts={scheduledPosts}
            isDarkMode={isDarkMode}
            calendarRef={calendarRef}
            postRefs={postRefs}
            isDragging={isDragging}
            selectedPostIds={selectedPostIds}
            setIsDraggingPost={setIsDraggingPost}
            handleMouseDown={handleMouseDown}
            handleMouseMove={handleMouseMove}
            handleMouseUp={handleMouseUp}
            handlePostClick={handlePostClick}
            handleDeletePost={handleDeletePost}
            handleTogglePostSelection={handleTogglePostSelection}
            handlePostDrop={handlePostDrop}
            onDayClick={(date) => {
              advancedOnboarding.completeActionStep("content-machine-calendar");
              setSinglePostDate(date);
              setSinglePostDialogOpen(true);
            }}
            dragStart={dragStart}
            dragEnd={dragEnd}
            heatmapData={heatmapData}
            heatmapEnabled={heatmapEnabled}
          />
            </div>
          </div>
        </CalendarProvider>
      </div>

      {/* Schedule Posts Dialog */}
      <SchedulePostsDialog
        key={`schedule-posts-${defaultToneOfVoice}`}
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        categories={categories}
        dailyPostsGoal={dailyPostsGoal}
        defaultTone={defaultToneOfVoice}
        initialStartTime={schedulingStartTime}
        initialTimeGap={schedulingTimeGap}
        onSchedulingPrefsChange={updateSchedulingPrefs}
        onSchedule={handleSchedulePosts}
        remainingCapacity={remainingPostCapacity}
        capacityMessage={
          remainingPostCapacity <= 0
            ? getPostCapacityMessage(1)
            : null
        }
      />

      {/* Schedule Single Post Dialog */}
      <ScheduleSinglePostDialog
        key={`single-post-${defaultToneOfVoice}`}
        open={singlePostDialogOpen}
        onOpenChange={setSinglePostDialogOpen}
        categories={categories}
        date={singlePostDate}
        defaultTone={defaultToneOfVoice}
        onSchedule={handleScheduleSinglePost}
        remainingCapacity={remainingPostCapacity}
        capacityMessage={scheduleBlockedMessage}
        onboardingTargetId="content-machine-single-post-dialog"
      />

      {/* Post Edit Dialog */}
      <PostEditDialog
        open={postEditDialogOpen}
        onOpenChange={setPostEditDialogOpen}
        post={selectedPost}
        allPosts={scheduledPosts}
        schedulingTimeGap={schedulingTimeGap}
        characterLimit={twitterCharacterLimit}
        onSave={handleSavePost}
        onRegenerate={handleRegeneratePost}
        onGenerateImage={handleGenerateImage}
        onRemoveImage={handleRemoveImage}
        onAttachImage={handleAttachImage}
        onDelete={handleDeletePost}
        onPublish={handlePublishPost}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedPostIds.size} posts
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {selectedPostIds.size} post
              {selectedPostIds.size > 1 ? "s" : ""}? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              className="bg-destructive dark:bg-destructive/60 hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Time Conflict Dialog */}
      <Dialog
        open={timeConflictDialogOpen}
        onOpenChange={(open) => {
          setTimeConflictDialogOpen(open);
          if (!open) setConflictData(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Time Conflict</DialogTitle>
          </DialogHeader>
          {conflictData && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                There is already a post scheduled at{" "}
                <span className="font-medium text-foreground">
                  {conflictData.targetDate.toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>{" "}
                on this day
              </p>
              <div className="space-y-2">
                <Label htmlFor="newTime">
                  Select a new time for your post:
                </Label>
                <Input
                  id="newTime"
                  type="time"
                  value={conflictData.newTime}
                  onChange={(e) =>
                    setConflictData((prev) =>
                      prev ? { ...prev, newTime: e.target.value } : null,
                    )
                  }
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setTimeConflictDialogOpen(false);
                    setConflictData(null);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleConflictResolve}>Move Post</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Scheduling History Drawer */}
      <SchedulingHistoryDrawer
        open={historyDrawerOpen}
        onOpenChange={setHistoryDrawerOpen}
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
        }))}
      />

      {/* Floating selection popup */}
      {selectedPostIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-background border rounded-lg shadow-lg px-4 py-3">
          <span className="text-sm font-medium mr-2">
            {selectedPostIds.size} post{selectedPostIds.size > 1 ? "s" : ""} selected
          </span>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleClearSelection}
          >
            <X className="h-4 w-4 mr-2" />
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
