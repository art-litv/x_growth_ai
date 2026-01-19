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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  X,
  Layers,
  CalendarPlus,
  Trash2,
  CalendarX2,
  History,
  Search,
  ChevronsUpDown,
  Check,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { CategoriesDrawer } from "./categories-drawer";
import { SchedulePostsDialog } from "./schedule-posts-dialog";
import { VOICE_STYLES, type VoiceStyle } from "@/lib/constants/voice-styles";
import { ScheduleSinglePostDialog } from "./schedule-single-post-dialog";
import { PostEditDialog } from "./post-edit-dialog";
import { SchedulingHistoryDrawer } from "./scheduling-history-drawer";
import { type CategoryDistribution } from "./multi-range-slider";
import {
  CalendarProvider,
  CalendarDatePagination,
  CalendarHeader,
  CalendarBody,
  CalendarWeekBody,
  CalendarItem,
  CalendarViewSelector,
  useCalendarMonth,
  useCalendarYear,
  useCalendarViewMode,
} from "@/components/ui/calendar";
import { addDays } from "date-fns";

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
  scheduledDate: Date;
  status: "generating" | "generated" | "published";
  voiceStyleId?: string | null;
  authorUsername?: string | null;
}

interface CategoriesPageClientProps {
  initialCategories: Category[];
  globalKeywords: Keyword[];
  dailyPostsGoal?: number;
  initialScheduledPosts?: ScheduledPost[];
  schedulingStartTime: string;
  schedulingTimeGap: number;
}

// Tags MultiSelect Component with search
function TagsMultiSelect({
  keywords,
  selectedIds,
  onToggle,
}: {
  keywords: Keyword[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredKeywords = keywords.filter((k) =>
    k.keyword.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const selectedKeywords = keywords.filter((k) => selectedIds.includes(k.id));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex min-h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <div className="flex flex-wrap gap-1 flex-1">
            {selectedKeywords.length === 0 ? (
              <span className="text-muted-foreground">Select tags...</span>
            ) : (
              selectedKeywords.map((keyword) => (
                <Badge
                  key={keyword.id}
                  variant="secondary"
                  className="text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggle(keyword.id);
                  }}
                >
                  {keyword.keyword}
                  <X className="h-3 w-3 ml-1 cursor-pointer" />
                </Badge>
              ))
            )}
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50 ml-2" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start">
        <div className="p-2 border-b">
          <div className="flex items-center gap-2 px-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>
        <div className="max-h-48 overflow-y-auto p-1">
          {filteredKeywords.length === 0 ? (
            <p className="text-sm text-muted-foreground p-2 text-center">
              No tags found
            </p>
          ) : (
            filteredKeywords.map((keyword) => {
              const isSelected = selectedIds.includes(keyword.id);
              return (
                <button
                  key={keyword.id}
                  type="button"
                  onClick={() => onToggle(keyword.id)}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent cursor-pointer"
                >
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded-sm border ${
                      isSelected
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-input"
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                  {keyword.keyword}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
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
  initialScheduledPosts = [],
  schedulingStartTime: initialStartTime,
  schedulingTimeGap: initialTimeGap,
}: CategoriesPageClientProps) {
  const { resolvedTheme } = useTheme();
  const isDarkMode = resolvedTheme === "dark";
  const [categories, setCategories] = useState(initialCategories);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(
    null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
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
  const [selectedPost, setSelectedPost] = useState<ScheduledPost | null>(null);
  const [postEditDialogOpen, setPostEditDialogOpen] = useState(false);
  const [selectedPostIds, setSelectedPostIds] = useState<Set<string>>(
    new Set(),
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [timeConflictDialogOpen, setTimeConflictDialogOpen] = useState(false);
  const [conflictData, setConflictData] = useState<{
    postId: string;
    targetDate: Date;
    conflictingPost: ScheduledPost;
    newTime: string;
  } | null>(null);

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

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("");
  const [defaultToneOfVoice, setDefaultToneOfVoice] = useState<string | null>(
    null,
  );
  const [selectedKeywordIds, setSelectedKeywordIds] = useState<string[]>([]);

  const PRESET_COLORS = [
    "#ef4444",
    "#f97316",
    "#eab308",
    "#22c55e",
    "#14b8a6",
    "#3b82f6",
    "#8b5cf6",
    "#ec4899",
    "#6b7280",
    "#78716c",
  ];

  const getRandomColor = () =>
    PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)];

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
          };

          // Update the post in state if it exists
          setScheduledPosts((prev) =>
            prev.map((post) =>
              post.id === updated.id
                ? {
                    ...post,
                    title: updated.title || post.title,
                    content: updated.content || post.content,
                    status: updated.title
                      ? ("generated" as const)
                      : post.status,
                  }
                : post,
            ),
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const resetForm = () => {
    setName("");
    setDescription("");
    setColor(getRandomColor());
    setDefaultToneOfVoice("professional");
    setSelectedKeywordIds([]);
    setEditingCategory(null);
  };

  const openCreateDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (category: Category) => {
    setEditingCategory(category);
    setName(category.name);
    setDescription(category.description || "");
    setColor(category.color || getRandomColor());
    setDefaultToneOfVoice(category.default_tone_of_voice);
    setSelectedKeywordIds(
      category.category_keywords
        .filter((ck) => ck.keyword)
        .map((ck) => ck.keyword!.id),
    );
    setDialogOpen(true);
  };

  const toggleKeyword = (keywordId: string) => {
    setSelectedKeywordIds((prev) =>
      prev.includes(keywordId)
        ? prev.filter((id) => id !== keywordId)
        : [...prev, keywordId],
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }

    setIsCreating(true);
    try {
      if (editingCategory) {
        // Update existing category
        const { error: updateError } = await supabase
          .from("categories")
          .update({
            name: name.trim(),
            description: description.trim() || null,
            color,
            default_tone_of_voice: defaultToneOfVoice,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingCategory.id);

        if (updateError) throw updateError;

        // Update keywords: remove old ones, add new ones
        const existingKeywordIds = editingCategory.category_keywords
          .filter((ck) => ck.keyword)
          .map((ck) => ck.keyword!.id);

        const toRemove = existingKeywordIds.filter(
          (id) => !selectedKeywordIds.includes(id),
        );
        const toAdd = selectedKeywordIds.filter(
          (id) => !existingKeywordIds.includes(id),
        );

        // Remove keywords
        for (const keywordId of toRemove) {
          await supabase
            .from("category_keywords")
            .delete()
            .eq("category_id", editingCategory.id)
            .eq("keyword_id", keywordId);
        }

        // Add keywords
        for (const keywordId of toAdd) {
          await supabase
            .from("category_keywords")
            .insert({ category_id: editingCategory.id, keyword_id: keywordId });
        }

        // Update local state
        setCategories((prev) =>
          prev.map((c) =>
            c.id === editingCategory.id
              ? {
                  ...c,
                  name: name.trim(),
                  description: description.trim() || null,
                  color,
                  default_tone_of_voice: defaultToneOfVoice,
                  category_keywords: selectedKeywordIds.map((id) => ({
                    id: `temp-${id}`,
                    keyword: globalKeywords.find((k) => k.id === id) || null,
                  })),
                }
              : c,
          ),
        );

        toast.success("Category updated");
      } else {
        // Create new category
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          toast.error("Not authenticated");
          return;
        }

        const { data: newCategory, error: createError } = await supabase
          .from("categories")
          .insert({
            name: name.trim(),
            description: description.trim() || null,
            color,
            default_tone_of_voice: defaultToneOfVoice,
            user_id: authUser.id,
          })
          .select()
          .single();

        if (createError) throw createError;

        // Add keywords to category
        for (const keywordId of selectedKeywordIds) {
          await supabase
            .from("category_keywords")
            .insert({ category_id: newCategory.id, keyword_id: keywordId });
        }

        // Update local state
        setCategories((prev) => [
          ...prev,
          {
            ...newCategory,
            category_keywords: selectedKeywordIds.map((id) => ({
              id: `temp-${id}`,
              keyword: globalKeywords.find((k) => k.id === id) || null,
            })),
            category_followers: [],
          },
        ]);

        toast.success("Category created");
      }

      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error(
        editingCategory
          ? "Failed to update category"
          : "Failed to create category",
      );
      console.error(error);
    } finally {
      setIsCreating(false);
    }
  };

  const openDeleteDialog = (category: Category) => {
    setCategoryToDelete(category);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!categoryToDelete) return;

    try {
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", categoryToDelete.id);

      if (error) throw error;

      setCategories((prev) => prev.filter((c) => c.id !== categoryToDelete.id));
      toast.success("Category deleted");
    } catch (error) {
      toast.error("Failed to delete category");
      console.error(error);
    } finally {
      setDeleteDialogOpen(false);
      setCategoryToDelete(null);
    }
  };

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
    console.log("handleSchedulePosts called with params:", params);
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

            // Check if adding time gap would overflow past 23:00 or into next day
            const latestHour = latestTime.getHours();
            const latestMinute = latestTime.getMinutes();
            const newTotalMinutes =
              latestHour * 60 + latestMinute + params.timeGapMinutes;

            if (newTotalMinutes >= 23 * 60) {
              if (params.dateRange === "date") {
                // Single date mode - stop scheduling, don't overflow to next day
                shouldStop = true;
                break;
              }
              // Would overflow past 23:00, move to next day at start time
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
                scheduledDateTime.getMinutes() + params.timeGapMinutes,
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
      if (!foundCategory) break;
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
      toast.error("Failed to schedule posts");
    }
  };

  const handleScheduleSinglePost = async (params: {
    date: Date;
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    voiceStyleId?: string;
  }) => {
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
          // Would overflow past 23:00, move to next day at start time
          targetDate = addDays(params.date, 1);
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
            },
          ],
          scheduleRunMetadata: {
            dateRangeStart: dateStr,
            dateRangeEnd: dateStr,
            categories: [params.categoryName],
            startTime: scheduledDateTime.toTimeString().slice(0, 5),
            timeGap: schedulingTimeGap,
            postsPerDay: 1,
          },
        }),
      });

      if (!scheduleResponse.ok) {
        throw new Error("Failed to save post");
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
    setScheduledPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              status: "generating" as const,
              title: "Regenerating...",
              content: "",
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
              categoryId: post.categoryId,
              categoryName: post.categoryName,
              scheduledDate: post.scheduledDate.toISOString(),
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

                setScheduledPosts((prev) =>
                  prev.map((p) =>
                    p.id === post.id
                      ? {
                          ...p,
                          status: "generated" as const,
                          title: newTitle,
                          content: newContent,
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
                      }
                    : prev,
                );
                toast.success("Post regenerated!");
              }
            } catch (e) {
              console.error("Failed to parse SSE:", e);
            }
          }
        }
      }
    } catch (error) {
      console.error("Regeneration failed:", error);
      toast.error("Failed to regenerate post");

      setScheduledPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                status: "generated" as const,
                title: "Regeneration failed",
              }
            : p,
        ),
      );
    }
  };

  const handleGenerateImage = async (post: ScheduledPost) => {
    toast.info(`Generating image for "${post.title}"...`);

    try {
      const response = await fetch("/api/posts/generate/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postContent: post.content,
          prompt: "Modern, clean social media graphic",
        }),
      });

      if (!response.ok) throw new Error("Failed to generate image");

      const { imageUrl } = await response.json();

      if (imageUrl) {
        const supabase = createClient();
        await supabase
          .from("generated_posts")
          .update({ image_url: imageUrl })
          .eq("id", post.id);

        setScheduledPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, imageUrl } : p)),
        );
        setSelectedPost((prev) =>
          prev?.id === post.id ? { ...prev, imageUrl } : prev,
        );
        toast.success("Image generated!");
      } else {
        throw new Error("No image returned");
      }
    } catch (error) {
      console.error("Image generation failed:", error);
      toast.error("Failed to generate image");
    }
  };

  const handlePublishPost = async (post: ScheduledPost) => {
    const postId = post.id;

    // Use API to update database and record activity
    try {
      const response = await fetch(`/api/posts/${postId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: post.content,
          tags: [],
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to publish post");
      }

      // Update local state AFTER successful API call
      setScheduledPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, status: "published" as const } : p,
        ),
      );
      setSelectedPost((prev) =>
        prev?.id === postId ? { ...prev, status: "published" as const } : prev,
      );

      toast.success("Post marked as published!");
    } catch (error) {
      console.error("Failed to update post status:", error);
      toast.error("Failed to update post status");
    }
  };

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Calendar */}
      <div className="flex-1 min-h-0 flex flex-col">
        <CalendarProvider className="h-full flex-1" startDay={1}>
          <div className="p-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <CalendarDatePagination />
              <CalendarViewSelector />
            </div>

            <div className="flex items-center gap-2">
              {selectedPostIds.size > 0 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleClearSelection}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete {selectedPostIds.size} posts
                  </Button>
                </div>
              )}
              <Button
                variant="outline"
                onClick={() => setHistoryDrawerOpen(true)}
              >
                <History className="h-4 w-4 mr-2" />
                History
              </Button>
              <Button variant="outline" onClick={() => setDrawerOpen(true)}>
                <Layers className="h-4 w-4 mr-2" />
                Topics
              </Button>
              <Button onClick={() => setScheduleDialogOpen(true)}>
                <CalendarPlus className="h-4 w-4 mr-2" />
                Schedule Posts
              </Button>
            </div>
          </div>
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
              setSinglePostDate(date);
              setSinglePostDialogOpen(true);
            }}
            dragStart={dragStart}
            dragEnd={dragEnd}
          />
        </CalendarProvider>
      </div>

      {/* Categories Drawer */}
      <CategoriesDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        categories={categories}
        onCategoryClick={(category) => {
          openEditDialog(category);
          setDrawerOpen(false);
        }}
        onAddCategory={() => {
          openCreateDialog();
          setDrawerOpen(false);
        }}
        onDeleteCategory={(category) => {
          openDeleteDialog(category);
        }}
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? "Edit Topic" : "Create Topic"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., AI & Machine Learning"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this topic is about. This will be used in AI prompts for post generation."
                rows={3}
                className="max-h-[4.5rem] overflow-y-auto resize-none"
              />
              <p className="text-xs text-muted-foreground">
                This description will be included in AI prompts when generating
                posts.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Default Tone of Voice</Label>
              <Select
                value={defaultToneOfVoice || ""}
                onValueChange={(value) => setDefaultToneOfVoice(value || null)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select default tone..." />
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
                Default tone used when generating posts for this topic.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      color === c
                        ? "border-foreground scale-110"
                        : "border-transparent"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Tags</Label>
              {globalKeywords.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No tags available. Add tags in Settings first.
                </p>
              ) : (
                <TagsMultiSelect
                  keywords={globalKeywords}
                  selectedIds={selectedKeywordIds}
                  onToggle={toggleKeyword}
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setDialogOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={isCreating}>
                {isCreating && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                {editingCategory ? "Save" : "Create topic"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Category</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Are you sure you want to delete &quot;{categoryToDelete?.name}
            &quot;? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialogOpen(false);
                setCategoryToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Posts Dialog */}
      <SchedulePostsDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        categories={categories}
        dailyPostsGoal={dailyPostsGoal}
        initialStartTime={schedulingStartTime}
        initialTimeGap={schedulingTimeGap}
        onSchedulingPrefsChange={updateSchedulingPrefs}
        onSchedule={handleSchedulePosts}
      />

      {/* Schedule Single Post Dialog */}
      <ScheduleSinglePostDialog
        open={singlePostDialogOpen}
        onOpenChange={setSinglePostDialogOpen}
        categories={categories}
        date={singlePostDate}
        onSchedule={handleScheduleSinglePost}
      />

      {/* Post Edit Dialog */}
      <PostEditDialog
        open={postEditDialogOpen}
        onOpenChange={setPostEditDialogOpen}
        post={selectedPost}
        allPosts={scheduledPosts}
        schedulingTimeGap={schedulingTimeGap}
        onSave={handleSavePost}
        onRegenerate={handleRegeneratePost}
        onGenerateImage={handleGenerateImage}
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
    </div>
  );
}
