"use client";

import {
  getDay,
  getDaysInMonth,
  isSameDay,
  startOfDay,
  startOfWeek,
  endOfWeek,
  addDays,
  addWeeks,
  subWeeks,
  isBefore,
  format,
} from "date-fns";
import { atom, useAtom } from "jotai";
import {
  Check,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsUpDown,
  Plus,
} from "lucide-react";
import {
  createContext,
  memo,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type CalendarState = {
  month: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
  year: number;
};

const monthAtom = atom<CalendarState["month"]>(
  new Date().getMonth() as CalendarState["month"],
);
const yearAtom = atom<CalendarState["year"]>(new Date().getFullYear());
const weekViewDateAtom = atom<Date>(new Date());

export type CalendarViewMode = "month" | "week" | "agenda";

export const useWeekViewDate = () => useAtom(weekViewDateAtom);

const subscribe = (callback: () => void) => {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
};

const getSnapshot = (): CalendarViewMode => {
  try {
    const stored = localStorage.getItem("calendar-view-mode");
    if (stored) {
      const parsed = JSON.parse(stored);
      if (["month", "week", "agenda"].includes(parsed)) return parsed;
    }
  } catch {}
  return "month";
};

const getServerSnapshot = (): CalendarViewMode => "month";

export const useCalendarMonth = () => useAtom(monthAtom);
export const useCalendarYear = () => useAtom(yearAtom);

export const useCalendarViewMode = (): [
  CalendarViewMode,
  (mode: CalendarViewMode) => void,
] => {
  const viewMode = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setViewMode = useCallback((mode: CalendarViewMode) => {
    localStorage.setItem("calendar-view-mode", JSON.stringify(mode));
    window.dispatchEvent(
      new StorageEvent("storage", { key: "calendar-view-mode" }),
    );
  }, []);

  return [viewMode, setViewMode];
};

type CalendarContextProps = {
  locale: Intl.LocalesArgument;
  startDay: number;
};

const CalendarContext = createContext<CalendarContextProps>({
  locale: "en-US",
  startDay: 0,
});

type ComboboxProps = {
  value: string;
  setValue: (value: string) => void;
  data: {
    value: string;
    label: string;
  }[];
  labels: {
    button: string;
    empty: string;
    search: string;
  };
  className?: string;
};

export const monthsForLocale = (
  localeName: Intl.LocalesArgument,
  monthFormat: Intl.DateTimeFormatOptions["month"] = "long",
) => {
  const format = new Intl.DateTimeFormat(localeName, { month: monthFormat })
    .format;

  return [...new Array(12).keys()].map((m) =>
    format(new Date(Date.UTC(2021, m, 2))),
  );
};

export const daysForLocale = (
  locale: Intl.LocalesArgument,
  startDay: number,
) => {
  const weekdays: string[] = [];
  const baseDate = new Date(2024, 0, startDay);

  for (let i = 0; i < 7; i++) {
    weekdays.push(
      new Intl.DateTimeFormat(locale, { weekday: "short" }).format(baseDate),
    );
    baseDate.setDate(baseDate.getDate() + 1);
  }

  return weekdays;
};

const Combobox = ({
  value,
  setValue,
  data,
  labels,
  className,
}: ComboboxProps) => {
  const [open, setOpen] = useState(false);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          className={cn("w-40 justify-between capitalize", className)}
          variant="outline"
        >
          {value
            ? data.find((item) => item.value === value)?.label
            : labels.button}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-40 p-0">
        <Command
          filter={(value, search) => {
            const label = data.find((item) => item.value === value)?.label;

            return label?.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
          }}
        >
          <CommandInput placeholder={labels.search} />
          <CommandList>
            <CommandEmpty>{labels.empty}</CommandEmpty>
            <CommandGroup>
              {data.map((item) => (
                <CommandItem
                  className="capitalize"
                  key={item.value}
                  onSelect={(currentValue) => {
                    if (currentValue !== value) {
                      setValue(currentValue);
                    }
                    setOpen(false);
                  }}
                  value={item.value}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === item.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

type OutOfBoundsDayProps = {
  day: number;
};

const OutOfBoundsDay = ({ day }: OutOfBoundsDayProps) => (
  <div className="relative h-full w-full bg-secondary dark:bg-accent p-2 text-neutral-400 text-sm">
    {day}
  </div>
);

export type CalendarBodyProps<T> = {
  items: T[];
  getItemDate: (item: T) => Date;
  renderItems: (items: T[], day: number, date: Date) => ReactNode;
  onDayDrop?: (day: number, date: Date, dataTransfer: DataTransfer) => void;
  onDayClick?: (date: Date) => void;
};

export const CalendarBody = <T,>({
  items,
  getItemDate,
  renderItems,
  onDayDrop,
  onDayClick,
}: CalendarBodyProps<T>) => {
  const [month] = useCalendarMonth();
  const [year] = useCalendarYear();
  const { startDay } = useContext(CalendarContext);

  const currentMonthDate = useMemo(
    () => new Date(year, month, 1),
    [year, month],
  );
  const daysInMonth = useMemo(
    () => getDaysInMonth(currentMonthDate),
    [currentMonthDate],
  );
  const firstDay = useMemo(
    () => (getDay(currentMonthDate) - startDay + 7) % 7,
    [currentMonthDate, startDay],
  );

  const prevMonthData = useMemo(() => {
    const prevMonth = month === 0 ? 11 : month - 1;
    const prevMonthYear = month === 0 ? year - 1 : year;
    const prevMonthDays = getDaysInMonth(new Date(prevMonthYear, prevMonth, 1));
    const prevMonthDaysArray = Array.from(
      { length: prevMonthDays },
      (_, i) => i + 1,
    );
    return { prevMonthDays, prevMonthDaysArray };
  }, [month, year]);

  const nextMonthData = useMemo(() => {
    const nextMonth = month === 11 ? 0 : month + 1;
    const nextMonthYear = month === 11 ? year + 1 : year;
    const nextMonthDays = getDaysInMonth(new Date(nextMonthYear, nextMonth, 1));
    const nextMonthDaysArray = Array.from(
      { length: nextMonthDays },
      (_, i) => i + 1,
    );
    return { nextMonthDaysArray };
  }, [month, year]);

  const itemsByDay = useMemo(() => {
    const result: { [day: number]: T[] } = {};
    for (let day = 1; day <= daysInMonth; day++) {
      result[day] = items
        .filter((item) => {
          return isSameDay(getItemDate(item), new Date(year, month, day));
        })
        .sort((a, b) => getItemDate(a).getTime() - getItemDate(b).getTime());
    }
    return result;
  }, [items, getItemDate, daysInMonth, year, month]);

  const days: ReactNode[] = [];

  for (let i = 0; i < firstDay; i++) {
    const day =
      prevMonthData.prevMonthDaysArray[
        prevMonthData.prevMonthDays - firstDay + i
      ];

    if (day) {
      days.push(<OutOfBoundsDay day={day} key={`prev-${i}`} />);
    }
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const itemsForDay = itemsByDay[day] || [];
    const date = new Date(year, month, day);

    days.push(
      <div
        className="group relative flex h-full w-full flex-col gap-1 p-2 text-muted-foreground text-sm"
        key={day}
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.classList.add("bg-primary/10");
        }}
        onDragLeave={(e) => {
          e.currentTarget.classList.remove("bg-primary/10");
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.currentTarget.classList.remove("bg-primary/10");
          onDayDrop?.(day, date, e.dataTransfer);
        }}
      >
        {day}
        {onDayClick && !isBefore(startOfDay(date), startOfDay(new Date())) && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDayClick(date);
            }}
            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-primary/90 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
        {renderItems(itemsForDay, day, date)}
      </div>,
    );
  }

  const remainingDays = 7 - ((firstDay + daysInMonth) % 7);
  if (remainingDays < 7) {
    for (let i = 0; i < remainingDays; i++) {
      const day = nextMonthData.nextMonthDaysArray[i];

      if (day) {
        days.push(<OutOfBoundsDay day={day} key={`next-${i}`} />);
      }
    }
  }

  const totalRows = Math.ceil(days.length / 7);

  return (
    <div
      className="grid flex-grow grid-cols-7"
      style={{ gridTemplateRows: `repeat(${totalRows}, 1fr)` }}
    >
      {days.map((day, index) => (
        <div
          className={cn(
            "relative overflow-hidden border-t border-r min-h-0",
            index % 7 === 6 && "border-r-0",
          )}
          key={index}
        >
          {day}
        </div>
      ))}
    </div>
  );
};

const HOUR_HEIGHT = 60;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export type HeatmapCell = { avg: number; count: number };

export type CalendarWeekBodyProps<T> = {
  items: T[];
  getItemDate: (item: T) => Date;
  renderItem: (item: T) => ReactNode;
  onTimeSlotClick?: (date: Date) => void;
  onTimeSlotDrop?: (date: Date, dataTransfer: DataTransfer) => void;
  heatmapData?: Map<string, HeatmapCell>;
  heatmapEnabled?: boolean;
};

function formatHeatmapValue(value: number): string {
  if (value >= 1000000) return `~${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `~${(value / 1000).toFixed(1)}K`;
  return `~${value}`;
}

function getHeatmapIntensity(
  value: number,
  max: number,
): { bg: string; label: string; text: string } {
  if (max === 0 || value === 0) return { bg: "transparent", label: "", text: "" };
  const ratio = value / max;
  const label = formatHeatmapValue(value);
  // light-dark() picks first value in light theme, second in dark theme
  // light-dark(): light theme uses brighter tints, dark theme uses low-lightness greens with more opacity
  if (ratio <= 0.25) return { bg: "light-dark(oklch(0.92 0.05 152 / 0.3), oklch(0.35 0.04 152 / 0.35))", label, text: "light-dark(oklch(0.77 0.05 152), oklch(0.65 0.05 152))" };
  if (ratio <= 0.5) return { bg: "light-dark(oklch(0.85 0.08 152 / 0.35), oklch(0.38 0.06 152 / 0.45))", label, text: "light-dark(oklch(0.70 0.08 152), oklch(0.70 0.08 152))" };
  if (ratio <= 0.75) return { bg: "light-dark(oklch(0.75 0.12 152 / 0.4), oklch(0.42 0.08 152 / 0.55))", label, text: "light-dark(oklch(0.60 0.12 152), oklch(0.75 0.10 152))" };
  return { bg: "light-dark(oklch(0.65 0.16 152 / 0.5), oklch(0.45 0.10 152 / 0.65))", label, text: "light-dark(oklch(0.50 0.16 152), oklch(0.80 0.12 152))" };
}

export const CalendarWeekBody = <T,>({
  items,
  getItemDate,
  renderItem,
  onTimeSlotClick,
  onTimeSlotDrop,
  heatmapData,
  heatmapEnabled,
}: CalendarWeekBodyProps<T>) => {
  const [weekViewDate] = useWeekViewDate();
  const { startDay, locale } = useContext(CalendarContext);

  const weekStart = useMemo(() => {
    return startOfWeek(weekViewDate, {
      weekStartsOn: startDay as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
  }, [weekViewDate, startDay]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const itemsByDayAndHour = useMemo(() => {
    const result: Map<string, T[]> = new Map();

    items.forEach((item) => {
      const itemDate = getItemDate(item);
      weekDays.forEach((day) => {
        if (isSameDay(itemDate, day)) {
          const hour = itemDate.getHours();
          const key = `${format(day, "yyyy-MM-dd")}-${hour}`;
          const existing = result.get(key) || [];
          existing.push(item);
          result.set(key, existing);
        }
      });
    });

    return result;
  }, [items, getItemDate, weekDays]);

  const heatmapMax = useMemo(() => {
    if (!heatmapEnabled || !heatmapData) return 0;
    let max = 0;
    heatmapData.forEach((cell) => {
      if (cell.avg > max) max = cell.avg;
    });
    return max;
  }, [heatmapEnabled, heatmapData]);

  const daysHeader = useMemo(() => {
    return weekDays.map((day) => ({
      date: day,
      dayName: new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
        day,
      ),
      dayNumber: day.getDate(),
      isToday: isSameDay(day, new Date()),
    }));
  }, [weekDays, locale]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Scrollable time grid with header */}
      <div
        className="flex-1 overflow-y-auto overflow-x-hidden"
        style={{ scrollbarGutter: "stable" }}
      >
        {/* Week header with days - inside scrollable area */}
        <div className="flex shrink-0 border-b sticky top-0 bg-background z-10">
          <div className="w-[60px] shrink-0 border-r" />
          <div className="flex-1 grid grid-cols-7">
            {daysHeader.map(({ date, dayName, dayNumber, isToday }, index) => (
              <div
                key={date.toISOString()}
                className={cn(
                  "p-3 text-center border-r bg-background",
                  index === 6 && "border-r-0",
                  isToday && "bg-primary/5",
                )}
              >
                <div className="text-sm font-medium text-neutral-400">
                  {dayName}
                </div>
                <div
                  className={cn(
                    "text-lg font-semibold mt-1",
                    isToday && "text-primary",
                  )}
                >
                  {dayNumber}
                </div>
              </div>
            ))}
          </div>
        </div>
        {HOURS.map((hour) => (
          <div key={hour} className="flex">
            {/* Time label */}
            <div
              className="w-[60px] shrink-0 p-1 text-xs text-muted-foreground text-right pr-2 border-r border-b bg-background"
              style={{ height: HOUR_HEIGHT }}
            >
              {format(new Date(2000, 0, 1, hour), "HH:mm")}
            </div>

            {/* Day columns for this hour */}
            <div className="flex-1 grid grid-cols-7">
              {weekDays.map((day, index) => {
                const key = `${format(day, "yyyy-MM-dd")}-${hour}`;
                const itemsInSlot = itemsByDayAndHour.get(key) || [];
                const slotDate = new Date(day);
                slotDate.setHours(hour, 0, 0, 0);
                const isPast = isBefore(slotDate, new Date());
                const isToday = isSameDay(day, new Date());

                const heatmapCell =
                  heatmapEnabled && heatmapData
                    ? heatmapData.get(`${day.getDay()}-${hour}`)
                    : undefined;
                const heatmapStyle = heatmapCell
                  ? getHeatmapIntensity(heatmapCell.avg, heatmapMax)
                  : undefined;

                return (
                  <div
                    key={key}
                    className={cn(
                      "group relative border-r border-b p-0.5",
                      index === 6 && "border-r-0",
                      !heatmapStyle && isToday && "bg-primary/5",
                      !heatmapStyle && isPast && "bg-muted/30",
                    )}
                    style={{
                      height: HOUR_HEIGHT,
                      ...(heatmapStyle
                        ? { backgroundColor: heatmapStyle.bg }
                        : {}),
                    }}
                    onClick={() => {
                      if (!isPast && onTimeSlotClick) {
                        onTimeSlotClick(slotDate);
                      }
                    }}
                    onDragOver={(e) => {
                      if (!isPast && onTimeSlotDrop) {
                        e.preventDefault();
                        e.currentTarget.classList.add("bg-primary/10");
                      }
                    }}
                    onDragLeave={(e) => {
                      e.currentTarget.classList.remove("bg-primary/10");
                    }}
                    onDrop={(e) => {
                      if (!isPast && onTimeSlotDrop) {
                        e.preventDefault();
                        e.currentTarget.classList.remove("bg-primary/10");
                        onTimeSlotDrop(slotDate, e.dataTransfer);
                      }
                    }}
                  >
                    {heatmapStyle?.label && (
                      <span
                        className="absolute bottom-0.5 right-1 text-[10px] font-semibold pointer-events-none select-none"
                        style={{ color: heatmapStyle.text }}
                      >
                        {heatmapStyle.label}
                      </span>
                    )}
                    {!isPast && onTimeSlotClick && itemsInSlot.length === 0 && (
                      <button
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-primary/90 cursor-pointer z-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTimeSlotClick(slotDate);
                        }}
                      >
                        <Plus className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <div className="flex flex-col gap-0.5 overflow-hidden h-full">
                      {itemsInSlot.slice(0, 2).map((item, idx) => (
                        <div key={idx} className="min-h-0">
                          {renderItem(item)}
                        </div>
                      ))}
                      {itemsInSlot.length > 2 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <button
                              className="text-muted-foreground text-xs hover:text-foreground cursor-pointer text-left"
                              onClick={(e) => e.stopPropagation()}
                            >
                              +{itemsInSlot.length - 2} more
                            </button>
                          </PopoverTrigger>
                          <PopoverContent
                            align="start"
                            className="w-64 p-2 z-50"
                          >
                            <div className="font-medium text-sm mb-2">
                              {format(slotDate, "EEE, MMM d")} at{" "}
                              {format(slotDate, "HH:mm")}
                            </div>
                            <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                              {itemsInSlot.map((item, idx) => (
                                <div key={idx}>{renderItem(item)}</div>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export type CalendarDatePickerProps = {
  className?: string;
  children: ReactNode;
};

export const CalendarDatePicker = ({
  className,
  children,
}: CalendarDatePickerProps) => (
  <div className={cn("flex items-center gap-1", className)}>{children}</div>
);

export type CalendarDatePaginationProps = {
  className?: string;
};

export const CalendarDatePagination = ({
  className,
}: CalendarDatePaginationProps) => {
  const [month, setMonth] = useCalendarMonth();
  const [year, setYear] = useCalendarYear();
  const [viewMode] = useCalendarViewMode();
  const [weekViewDate, setWeekViewDate] = useWeekViewDate();
  const { locale, startDay } = useContext(CalendarContext);

  const handlePreviousMonth = useCallback(() => {
    if (month === 0) {
      setMonth(11);
      setYear(year - 1);
    } else {
      setMonth((month - 1) as CalendarState["month"]);
    }
  }, [month, year, setMonth, setYear]);

  const handleNextMonth = useCallback(() => {
    if (month === 11) {
      setMonth(0);
      setYear(year + 1);
    } else {
      setMonth((month + 1) as CalendarState["month"]);
    }
  }, [month, year, setMonth, setYear]);

  const handlePreviousWeek = useCallback(() => {
    const newDate = subWeeks(weekViewDate, 1);
    setWeekViewDate(newDate);
  }, [weekViewDate, setWeekViewDate]);

  const handleNextWeek = useCallback(() => {
    const newDate = addWeeks(weekViewDate, 1);
    setWeekViewDate(newDate);
  }, [weekViewDate, setWeekViewDate]);

  const handleToday = useCallback(() => {
    const now = new Date();
    setMonth(now.getMonth() as CalendarState["month"]);
    setYear(now.getFullYear());
    setWeekViewDate(now);
  }, [setMonth, setYear, setWeekViewDate]);

  const monthName = useMemo(() => {
    return monthsForLocale(locale)[month];
  }, [locale, month]);

  const weekRange = useMemo(() => {
    if (viewMode !== "week") return null;
    const weekStart = startOfWeek(weekViewDate, {
      weekStartsOn: startDay as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    const weekEnd = endOfWeek(weekViewDate, {
      weekStartsOn: startDay as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    });
    return { start: weekStart, end: weekEnd };
  }, [viewMode, weekViewDate, startDay]);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button onClick={handleToday} variant="outline" size="sm">
        Today
      </Button>
      <Button
        onClick={viewMode === "week" ? handlePreviousWeek : handlePreviousMonth}
        size="icon"
        variant="ghost"
      >
        <ChevronLeftIcon size={16} />
      </Button>
      <Button
        onClick={viewMode === "week" ? handleNextWeek : handleNextMonth}
        size="icon"
        variant="ghost"
      >
        <ChevronRightIcon size={16} />
      </Button>
      <span className="text-lg font-bold capitalize">
        {viewMode === "week" && weekRange
          ? `${format(weekRange.start, "MMM d")} - ${format(weekRange.end, "MMM d, yyyy")}`
          : `${monthName} ${year}`}
      </span>
    </div>
  );
};

export type CalendarViewSelectorProps = {
  className?: string;
};

export const CalendarViewSelector = ({
  className,
}: CalendarViewSelectorProps) => {
  const [viewMode, setViewMode] = useCalendarViewMode();

  const viewOptions = [
    { value: "month", label: "Month" },
    { value: "week", label: "Week" },
    { value: "agenda", label: "Agenda" },
  ];

  return (
    <Combobox
      className={cn("w-28", className)}
      data={viewOptions}
      labels={{
        button: "View",
        empty: "No view found",
        search: "Search view",
      }}
      setValue={(value) => setViewMode(value as CalendarViewMode)}
      value={viewMode}
    />
  );
};

export type CalendarDateProps = {
  children: ReactNode;
};

export const CalendarDate = ({ children }: CalendarDateProps) => (
  <div className="flex items-center justify-between p-3">{children}</div>
);

export type CalendarHeaderProps = {
  className?: string;
};

export const CalendarHeader = ({ className }: CalendarHeaderProps) => {
  const { locale, startDay } = useContext(CalendarContext);

  // Memoize days data to avoid recalculating date formatting
  const daysData = useMemo(() => {
    return daysForLocale(locale, startDay);
  }, [locale, startDay]);

  return (
    <div className={cn("grid grid-cols-7 shrink-0", className)}>
      {daysData.map((day) => (
        <div
          className="p-3 text-center text-neutral-400 text-sm font-medium"
          key={day}
        >
          {day}
        </div>
      ))}
    </div>
  );
};

export type CalendarItemProps = {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

export const CalendarItem = memo(
  ({ children, className, style }: CalendarItemProps) => (
    <div className={cn("flex items-center gap-2", className)} style={style}>
      {children}
    </div>
  ),
);

CalendarItem.displayName = "CalendarItem";

export type CalendarProviderProps = {
  locale?: Intl.LocalesArgument;
  startDay?: number;
  children: ReactNode;
  className?: string;
};

export const CalendarProvider = ({
  locale = "en-US",
  startDay = 0,
  children,
  className,
}: CalendarProviderProps) => (
  <CalendarContext.Provider value={{ locale, startDay }}>
    <div
      className={cn(
        "relative flex flex-col border rounded-lg overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  </CalendarContext.Provider>
);
