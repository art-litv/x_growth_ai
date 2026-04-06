"use client";

import { useState, useMemo } from "react";
import {
  isSameDay,
  startOfDay,
  startOfWeek,
  addDays,
  addWeeks,
  subWeeks,
  getDaysInMonth,
  getDay,
} from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon, CalendarPlus, History, Flame, Info, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useCalendarViewMode,
  useCalendarMonth,
  useCalendarYear,
  useWeekViewDate,
  type CalendarViewMode,
  type CalendarState,
} from "@/components/ui/calendar";
import { ContentMachineAutopostingSwitch } from "./content-machine-autoposting-switch";
import { cn } from "@/lib/utils";

interface ScheduledPost {
  id: string;
  title: string;
  content: string;
  categoryId: string;
  categoryName: string;
  categoryColor?: string | null;
  scheduledDate: Date;
  status: "generating" | "generated" | "published" | "failed";
}

interface CalendarSidebarProps {
  scheduledPosts: ScheduledPost[];
  onPostClick: (post: ScheduledPost) => void;
  onScheduleClick: () => void;
  onHistoryClick: () => void;
  heatmapEnabled: boolean;
  onToggleHeatmap: () => void;
  allowHeatmap?: boolean;
  scheduleDisabled?: boolean;
  scheduleDisabledMessage?: string | null;
}

const MINI_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function CalendarSidebar({
  scheduledPosts,
  onPostClick,
  onScheduleClick,
  onHistoryClick,
  heatmapEnabled,
  onToggleHeatmap,
  allowHeatmap = false,
  scheduleDisabled = false,
  scheduleDisabledMessage = null,
}: CalendarSidebarProps) {
  const [viewMode, setViewMode] = useCalendarViewMode();
  const [, setMonth] = useCalendarMonth();
  const [, setYear] = useCalendarYear();
  const [weekViewDate, setWeekViewDate] = useWeekViewDate();

  // Mini calendar has its own independent month/year state
  const [miniMonth, setMiniMonth] = useState(new Date().getMonth());
  const [miniYear, setMiniYear] = useState(new Date().getFullYear());

  const miniMonthName = useMemo(() => {
    return new Date(miniYear, miniMonth).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
    });
  }, [miniMonth, miniYear]);

  const handlePrev = () => {
    if (viewMode === "week") {
      const newDate = subWeeks(weekViewDate, 1);
      setWeekViewDate(newDate);
      setMiniMonth(newDate.getMonth());
      setMiniYear(newDate.getFullYear());
      setMonth(newDate.getMonth() as CalendarState["month"]);
      setYear(newDate.getFullYear());
    } else {
      const newMonth = miniMonth === 0 ? 11 : miniMonth - 1;
      const newYear = miniMonth === 0 ? miniYear - 1 : miniYear;
      setMiniMonth(newMonth);
      setMiniYear(newYear);
      setMonth(newMonth as CalendarState["month"]);
      setYear(newYear);
    }
  };

  const handleNext = () => {
    if (viewMode === "week") {
      const newDate = addWeeks(weekViewDate, 1);
      setWeekViewDate(newDate);
      setMiniMonth(newDate.getMonth());
      setMiniYear(newDate.getFullYear());
      setMonth(newDate.getMonth() as CalendarState["month"]);
      setYear(newDate.getFullYear());
    } else {
      const newMonth = miniMonth === 11 ? 0 : miniMonth + 1;
      const newYear = miniMonth === 11 ? miniYear + 1 : miniYear;
      setMiniMonth(newMonth);
      setMiniYear(newYear);
      setMonth(newMonth as CalendarState["month"]);
      setYear(newYear);
    }
  };

  const handleHome = () => {
    const now = new Date();
    setMiniMonth(now.getMonth());
    setMiniYear(now.getFullYear());
    setMonth(now.getMonth() as CalendarState["month"]);
    setYear(now.getFullYear());
    setWeekViewDate(now);
  };

  // Build mini calendar grid
  const miniCalendarData = useMemo(() => {
    const firstDayOfMonth = new Date(miniYear, miniMonth, 1);
    const daysInMonth = getDaysInMonth(firstDayOfMonth);
    const startDayOfWeek = getDay(firstDayOfMonth); // 0=Sun

    // Previous month fill
    const prevMonthDays = getDaysInMonth(
      new Date(miniMonth === 0 ? miniYear - 1 : miniYear, miniMonth === 0 ? 11 : miniMonth - 1, 1)
    );

    const cells: { day: number; inMonth: boolean; date: Date }[] = [];

    for (let i = 0; i < startDayOfWeek; i++) {
      const day = prevMonthDays - startDayOfWeek + i + 1;
      const m = miniMonth === 0 ? 11 : miniMonth - 1;
      const y = miniMonth === 0 ? miniYear - 1 : miniYear;
      cells.push({ day, inMonth: false, date: new Date(y, m, day) });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ day, inMonth: true, date: new Date(miniYear, miniMonth, day) });
    }

    // Fill remaining row
    const remaining = 7 - (cells.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        const m = miniMonth === 11 ? 0 : miniMonth + 1;
        const y = miniMonth === 11 ? miniYear + 1 : miniYear;
        cells.push({ day: i, inMonth: false, date: new Date(y, m, i) });
      }
    }

    return cells;
  }, [miniMonth, miniYear]);

  // Posts grouped by date string for dot indicators (one dot per post, max 4)
  const postsByDateKey = useMemo(() => {
    const map = new Map<string, { color: string }[]>();
    for (const post of scheduledPosts) {
      const key = post.scheduledDate.toDateString();
      if (!map.has(key)) map.set(key, []);
      const dots = map.get(key)!;
      if (dots.length < 4) {
        dots.push({ color: post.categoryColor || "#10b981" });
      }
    }
    return map;
  }, [scheduledPosts]);

  // Active week range for highlight — only when the week overlaps the displayed mini month
  const activeWeekRange = useMemo(() => {
    const weekStart = startOfWeek(weekViewDate, { weekStartsOn: 0 });
    const weekEnd = addDays(weekStart, 6);
    // Check if any day of the week falls in the mini calendar's month
    const weekOverlapsMiniMonth =
      (weekStart.getFullYear() === miniYear && weekStart.getMonth() === miniMonth) ||
      (weekEnd.getFullYear() === miniYear && weekEnd.getMonth() === miniMonth);
    if (!weekOverlapsMiniMonth) return null;
    return { start: startOfDay(weekStart), end: startOfDay(weekEnd) };
  }, [weekViewDate, miniMonth, miniYear]);

  const handleMiniDayClick = (date: Date) => {
    if (viewMode === "week") {
      setWeekViewDate(date);
    } else {
      setMonth(date.getMonth() as CalendarState["month"]);
      setYear(date.getFullYear());
    }
  };

  // Today's posts
  const todayPosts = useMemo(() => {
    const now = new Date();
    return scheduledPosts
      .filter((p) => isSameDay(p.scheduledDate, now))
      .sort((a, b) => a.scheduledDate.getTime() - b.scheduledDate.getTime());
  }, [scheduledPosts]);

  const today = new Date();

  const viewModes: { value: CalendarViewMode; label: string }[] = [
    { value: "month", label: "Monthly" },
    { value: "week", label: "Weekly" },
    { value: "agenda", label: "Agenda" },
  ];

  return (
    <div className="w-[280px] shrink-0 border-r flex flex-col p-4 gap-4 overflow-y-auto">
      {/* View Mode Toggle */}
      <div className="flex rounded-lg bg-muted p-1">
        {viewModes.map((mode) => (
          <button
            key={mode.value}
            onClick={() => setViewMode(mode.value)}
            className={cn(
              "flex-1 text-xs font-medium py-1.5 px-2 rounded-md transition-colors",
              viewMode === mode.value
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {mode.label}
          </button>
        ))}
      </div>

      <div className="h-px bg-border" />

      {/* Mini Calendar */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">{miniMonthName}</span>
          <div className="flex items-center gap-0.5">
            <button
              onClick={handleHome}
              className="p-1 rounded hover:bg-muted transition-colors cursor-pointer"
              title="Go to today"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handlePrev}
              className="p-1 rounded hover:bg-muted transition-colors cursor-pointer"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleNext}
              className="p-1 rounded hover:bg-muted transition-colors cursor-pointer"
            >
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 mb-1">
          {MINI_DAYS.map((d) => (
            <div
              key={d}
              className="text-center text-[10px] font-medium text-muted-foreground py-1"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {miniCalendarData.map((cell, i) => {
            const isToday = isSameDay(cell.date, today);
            const dots = postsByDateKey.get(cell.date.toDateString());
            const cellStart = startOfDay(cell.date);
            const isInActiveWeek =
              activeWeekRange &&
              cellStart >= activeWeekRange.start &&
              cellStart <= activeWeekRange.end;
            const isWeekStart = activeWeekRange && cellStart.getTime() === activeWeekRange.start.getTime();
            const isWeekEnd = activeWeekRange && cellStart.getTime() === activeWeekRange.end.getTime();

            return (
              <button
                key={i}
                onClick={() => handleMiniDayClick(cell.date)}
                className={cn(
                  "relative flex flex-col items-center justify-center h-[32px] text-xs transition-colors",
                  isToday && "rounded-sm",
                  !isToday && !isInActiveWeek && "rounded-sm",
                  !isToday && isInActiveWeek && isWeekStart && "rounded-l-sm",
                  !isToday && isInActiveWeek && isWeekEnd && "rounded-r-sm",
                  !cell.inMonth && "text-muted-foreground/40",
                  cell.inMonth && !isToday && "text-foreground hover:bg-muted",
                  isToday && "bg-primary text-primary-foreground font-bold",
                  isInActiveWeek && !isToday && "bg-blue-50 dark:bg-blue-950/30"
                )}
              >
                <span>{cell.day}</span>
                {dots && dots.length > 0 && (
                  <div className="flex gap-0.5 absolute bottom-0.5">
                    {dots.map((d, di) => (
                      <span
                        key={di}
                        className="block w-1 h-1 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-border" />

      {/* Today's Posts */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-sm font-medium">Today&apos;s Schedule</span>
          {todayPosts.length > 0 && (
            <span className="text-xs bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 font-medium">
              {todayPosts.length}
            </span>
          )}
        </div>

        {todayPosts.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No posts scheduled for today
          </p>
        ) : (
          <div className="space-y-1 overflow-y-auto">
            {todayPosts.map((post) => (
              <button
                key={post.id}
                onClick={() => onPostClick(post)}
                className="w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted transition-colors cursor-pointer"
              >
                <span
                  className="block w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: post.categoryColor || "#10b981",
                  }}
                />
                <span className="text-xs text-muted-foreground shrink-0">
                  {post.scheduledDate
                    .getHours()
                    .toString()
                    .padStart(2, "0")}
                  :
                  {post.scheduledDate
                    .getMinutes()
                    .toString()
                    .padStart(2, "0")}
                </span>
                <span className="text-xs truncate">
                  {post.status === "generating" ? "Generating..." : post.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="mt-auto space-y-2 pt-4">
        <div className="space-y-3 pb-4">
          {viewMode === "week" && allowHeatmap && (
            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5 cursor-help">
                    <Flame className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Heat Map</span>
                    <Info className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="right" className="max-w-[240px]">
                  <p className="text-xs">
                    Shows average impressions per time slot based on your posting history. Helps you find the best times to post.
                  </p>
                </TooltipContent>
              </Tooltip>
              <Switch checked={heatmapEnabled} onCheckedChange={onToggleHeatmap} />
            </div>
          )}
          <ContentMachineAutopostingSwitch />
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="block">
              <Button
                className="w-full"
                onClick={onScheduleClick}
                disabled={scheduleDisabled}
              >
                <CalendarPlus className="h-4 w-4 mr-2" />
                Schedule Posts
              </Button>
            </span>
          </TooltipTrigger>
          {scheduleDisabledMessage && (
            <TooltipContent side="right" className="max-w-[260px]">
              <p className="text-xs">{scheduleDisabledMessage}</p>
            </TooltipContent>
          )}
        </Tooltip>
        <Button
          variant="outline"
          className="w-full"
          onClick={onHistoryClick}
        >
          <History className="h-4 w-4 mr-2" />
          History
        </Button>
      </div>
    </div>
  );
}
