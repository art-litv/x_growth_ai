"use client";

import * as React from "react";
import { format } from "date-fns";
import {
  DayPicker,
  type DateRange as DayPickerDateRange,
} from "react-day-picker";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import "react-day-picker/style.css";

interface DateRange {
  from: string;
  to: string;
}

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  className?: string;
  placeholder?: string;
  minDate?: Date;
  maxDate?: Date;
  disableNavigation?: boolean;
}

export function DateRangePicker({
  value,
  onChange,
  className,
  placeholder = "Select date range",
  minDate,
  maxDate,
  disableNavigation,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);

  const selectedRange: DayPickerDateRange | undefined = React.useMemo(() => {
    if (!value.from && !value.to) return undefined;
    return {
      from: value.from ? new Date(value.from) : undefined,
      to: value.to ? new Date(value.to) : undefined,
    };
  }, [value]);

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return "";
    try {
      return format(new Date(dateStr), "MMM d, yyyy");
    } catch {
      return dateStr;
    }
  };

  const displayText = React.useMemo(() => {
    if (value.from && value.to) {
      if (value.from === value.to) {
        return formatDisplayDate(value.from);
      }
      return `${formatDisplayDate(value.from)} - ${formatDisplayDate(value.to)}`;
    }
    if (value.from) {
      return formatDisplayDate(value.from);
    }
    return placeholder;
  }, [value, placeholder]);

  const handleSelect = (range: DayPickerDateRange | undefined) => {
    if (!range) {
      onChange({ from: "", to: "" });
      return;
    }

    const fromStr = range.from ? format(range.from, "yyyy-MM-dd") : "";
    const toStr = range.to ? format(range.to, "yyyy-MM-dd") : fromStr;

    onChange({ from: fromStr, to: toStr });
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({ from: "", to: "" });
  };

  const hasValue = value.from || value.to;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "w-full justify-start text-left font-normal",
              !hasValue && "text-muted-foreground",
              hasValue && "pr-8",
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
            <span className="truncate">{displayText}</span>
          </Button>
        </PopoverTrigger>
        {hasValue && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-sm hover:bg-muted"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
      </div>
      <PopoverContent className="w-auto p-0" align="start">
        <DayPicker
          mode="range"
          selected={selectedRange}
          onSelect={handleSelect}
          numberOfMonths={1}
          showOutsideDays={!disableNavigation}
          disabled={[
            ...(minDate ? [{ before: minDate }] : []),
            ...(maxDate ? [{ after: maxDate }] : []),
          ]}
          hideNavigation={disableNavigation}
          classNames={{
            root: "p-3",
            months: "flex flex-col sm:flex-row gap-2",
            month: "flex flex-col gap-4",
            month_caption: "flex justify-center pt-1 relative items-center",
            caption_label: "text-sm font-medium",
            nav: "flex items-center gap-1",
            button_previous:
              "absolute left-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 inline-flex items-center justify-center rounded-md border border-input hover:bg-accent hover:text-accent-foreground",
            button_next:
              "absolute right-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 inline-flex items-center justify-center rounded-md border border-input hover:bg-accent hover:text-accent-foreground",
            month_grid: "w-full border-collapse space-y-1",
            weekdays: "flex",
            weekday:
              "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
            week: "flex w-full mt-2",
            day: "h-9 w-9 text-center text-sm p-0 relative focus-within:relative focus-within:z-20 rounded-md",
            day_button:
              "h-9 w-9 p-0 font-normal rounded-md hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
            selected:
              "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
            today: "bg-accent text-accent-foreground",
            outside: "text-muted-foreground opacity-50",
            disabled: "text-muted-foreground opacity-50",
            range_middle: "bg-accent text-accent-foreground rounded-none",
            range_start: "rounded-l-md rounded-r-none",
            range_end: "rounded-r-md rounded-l-none",
            hidden: "invisible",
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
