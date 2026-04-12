"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { Calendar, Clock, ChevronRight, ListOrdered, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface ScheduleRun {
  id: string;
  created_at: string | null;
  total_posts: number;
  date_range_start: string | null;
  date_range_end: string | null;
  categories: string[] | null;
  start_time: string | null;
  time_gap: number | null;
  posts_per_day: number | null;
}

interface ScheduleRunPost {
  id: string;
  title: string;
  content: string;
  status: string;
  scheduled_date: string | null;
  category_id: string | null;
  category_name?: string;
  image_url: string | null;
  created_at: string | null;
}

interface Category {
  id: string;
  name: string;
  color: string | null;
}

function CopyableInput({
  label,
  value,
  isTextarea,
  categoryColor,
}: {
  label: string;
  value: string;
  isTextarea?: boolean;
  categoryColor?: string | null;
}) {
  const [isHovered, setIsHovered] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    toast.success("Copied to clipboard");
  };

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">{label}</Label>
      <div
        className="relative"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {isTextarea ? (
          <Textarea
            value={value}
            disabled
            className="resize-none min-h-[120px] pr-10 disabled:opacity-70 disabled:cursor-default" />
        ) : (
          <div className="relative">
            {categoryColor && (
              <div
                className="absolute left-3 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full shrink-0"
                style={{ backgroundColor: categoryColor }}
              />
            )}
            <Input
              value={value}
              disabled
              className={cn(
                "pr-10 disabled:opacity-70 disabled:cursor-default",
                categoryColor && "pl-8",
              )}
            />
          </div>
        )}
        {isHovered && value && (
          <button
            type="button"
            onClick={handleCopy}
            className="absolute right-2 top-2 p-1 rounded hover:bg-muted cursor-pointer"
          >
            <Copy className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
      </div>
    </div>
  );
}

interface SchedulingHistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
}

export function SchedulingHistoryDrawer({
  open,
  onOpenChange,
  categories,
}: SchedulingHistoryDrawerProps) {
  // Current month bounds
  const currentMonthStart = useMemo(() => startOfMonth(new Date()), []);
  const currentMonthEnd = useMemo(() => endOfMonth(new Date()), []);

  // Default date range is current month
  const [dateRange, setDateRange] = useState(() => ({
    from: format(startOfMonth(new Date()), "yyyy-MM-dd"),
    to: format(endOfMonth(new Date()), "yyyy-MM-dd"),
  }));

  const [runs, setRuns] = useState<ScheduleRun[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedRun, setSelectedRun] = useState<ScheduleRun | null>(null);
  const [runPosts, setRunPosts] = useState<ScheduleRunPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [selectedPost, setSelectedPost] = useState<ScheduleRunPost | null>(
    null,
  );
  const [postDialogOpen, setPostDialogOpen] = useState(false);

  const getCategoryInfo = useCallback(
    (categoryId: string | null, categoryName?: string) => {
      // Use snapshot category_name if available (for historical data)
      const category = categoryId
        ? categories.find((c) => c.id === categoryId)
        : null;
      return {
        name: categoryName || category?.name || "Unknown",
        color: category?.color || null,
      };
    },
    [categories],
  );

  const fetchRuns = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateRange.from) params.set("startDate", dateRange.from);
      if (dateRange.to) params.set("endDate", dateRange.to);

      const response = await fetch(`/api/schedule-runs?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch");

      const data = await response.json();
      setRuns(data.runs || []);
    } catch (error) {
      console.error("Failed to fetch schedule runs:", error);
      toast.error("Failed to load scheduling history");
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  const fetchRunPosts = async (runId: string) => {
    setLoadingPosts(true);
    try {
      const response = await fetch(`/api/schedule-runs/${runId}`);
      if (!response.ok) throw new Error("Failed to fetch");

      const data = await response.json();
      setRunPosts(data.posts || []);
    } catch (error) {
      console.error("Failed to fetch run posts:", error);
      toast.error("Failed to load posts");
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchRuns();
    }
  }, [open, fetchRuns]);

  useEffect(() => {
    if (selectedRun) {
      fetchRunPosts(selectedRun.id);
    }
  }, [selectedRun]);

  const handleRunClick = (run: ScheduleRun) => {
    setSelectedRun(run);
  };

  const handleBackToList = () => {
    setSelectedRun(null);
    setRunPosts([]);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {selectedRun
              ? (format(
                  new Date(selectedRun.created_at ?? ""),
                  "MMM d, yyyy 'at' h:mm a",
                ) ?? "") +
                " • " +
                `${selectedRun.total_posts} posts`
              : "Scheduling History"}
          </SheetTitle>
          {!selectedRun && (
            <SheetDescription className="flex items-center gap-1.5 text-xs">
              History is cleaned up monthly
            </SheetDescription>
          )}
        </SheetHeader>

        {!selectedRun ? (
          <div className="px-4">
            <DateRangePicker
              value={dateRange}
              onChange={setDateRange}
              className="w-full"
              placeholder="Date range"
              minDate={currentMonthStart}
              maxDate={currentMonthEnd}
              disableNavigation
            />

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <OrbitLoader className="h-8 w-8 text-muted-foreground" />
              </div>
            ) : runs.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No scheduling runs found</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2 my-4 overflow-y-auto max-h-[75vh]">
                {runs.map((run) => (
                  <div
                    key={run.id}
                    className="border rounded-lg p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => handleRunClick(run)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <ListOrdered className="h-4 w-4 text-muted-foreground" />
                          {run.created_at
                            ? format(
                                new Date(run.created_at),
                                "MMM d, yyyy 'at' h:mm a",
                              )
                            : "Unknown date"}
                        </div>
                        <div className="mt-1.5 text-xs text-muted-foreground space-y-0.5">
                          <p>
                            <span className="font-medium">
                              {run.total_posts}
                            </span>{" "}
                            posts scheduled
                          </p>
                          {run.date_range_start && run.date_range_end && (
                            <p>
                              {run.date_range_start === run.date_range_end
                                ? format(
                                    new Date(run.date_range_start),
                                    "MMM d, yyyy",
                                  )
                                : `${format(
                                    new Date(run.date_range_start),
                                    "MMM d",
                                  )} - ${format(
                                    new Date(run.date_range_end),
                                    "MMM d, yyyy",
                                  )}`}
                            </p>
                          )}
                          {run.categories && run.categories.length > 0 && (
                            <p className="truncate">
                              {run.categories.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="px-4">
            <Button variant="ghost" size="sm" onClick={handleBackToList}>
              ← Back to list
            </Button>

            {loadingPosts ? (
              <div className="flex items-center justify-center py-12">
                <OrbitLoader className="h-8 w-8 text-muted-foreground" />
              </div>
            ) : runPosts.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <p>No posts found for this run</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2 mt-2 overflow-y-auto max-h-[85vh]">
                {runPosts.map((post) => (
                  <div
                    key={post.id}
                    className="border rounded-lg p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => {
                      setSelectedPost(post);
                      setPostDialogOpen(true);
                    }}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm truncate">
                            {post.title || "Untitled"}
                          </p>
                        </div>
                        {post.content && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                            {post.content}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1.5">
                          {post.scheduled_date && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {format(
                                new Date(post.scheduled_date),
                                "MMM d, h:mm a",
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SheetContent>

      <Dialog open={postDialogOpen} onOpenChange={setPostDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Post Details</DialogTitle>
          </DialogHeader>
          {selectedPost && (
            <div className="space-y-4">
              <CopyableInput
                label="Category"
                value={
                  getCategoryInfo(
                    selectedPost.category_id,
                    selectedPost.category_name,
                  ).name
                }
                categoryColor={
                  getCategoryInfo(
                    selectedPost.category_id,
                    selectedPost.category_name,
                  ).color
                }
              />
              <CopyableInput
                label="Scheduled Time"
                value={
                  selectedPost.scheduled_date
                    ? format(
                        new Date(selectedPost.scheduled_date),
                        "MMM d, yyyy 'at' h:mm a",
                      )
                    : "Not scheduled"
                }
              />
              <CopyableInput
                label="Title"
                value={selectedPost.title || "Untitled post"}
              />
              <CopyableInput
                label="Content"
                value={selectedPost.content || "Content not available"}
                isTextarea
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
