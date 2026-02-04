"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";

interface ScheduleRun {
  id: string;
  user_id: string;
  created_at: string;
  total_posts: number;
  date_range_start: string;
  date_range_end: string;
  categories: string[] | null;
  start_time: string;
  time_gap: number;
  posts_per_day: number;
  voice_style_id: string | null;
  author_username: string | null;
  error_message: string | null;
  user_email?: string;
}

export default function AdminSchedulesPage() {
  const [schedules, setSchedules] = useState<ScheduleRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedError, setSelectedError] = useState<string | null>(null);
  const [errorDialogOpen, setErrorDialogOpen] = useState(false);

  useEffect(() => {
    const fetchSchedules = async () => {
      const response = await fetch("/api/admin/schedules");
      if (response.ok) {
        const data = await response.json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data.schedules || []).map((s: any) => ({
          ...s,
          user_email: s.users?.email || "-",
        }));
        setSchedules(mapped);
      }
      setIsLoading(false);
    };

    fetchSchedules();
  }, []);

  const openErrorDialog = (errorMessage: string) => {
    setSelectedError(errorMessage);
    setErrorDialogOpen(true);
  };

  const columns: Column<ScheduleRun>[] = [
    {
      key: "user_email",
      header: "User",
      width: 200,
      minWidth: 150,
    },
    {
      key: "created_at",
      header: "Created",
      width: 160,
      minWidth: 120,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
    },
    {
      key: "total_posts",
      header: "Posts",
      width: 80,
      minWidth: 60,
    },
    {
      key: "posts_per_day",
      header: "Per Day",
      width: 90,
      minWidth: 70,
    },
    {
      key: "date_range_start",
      header: "Date Range",
      width: 180,
      minWidth: 140,
      render: (_, row) => `${row.date_range_start} to ${row.date_range_end}`,
    },
    {
      key: "start_time",
      header: "Start Time",
      width: 100,
      minWidth: 80,
    },
    {
      key: "time_gap",
      header: "Gap (min)",
      width: 100,
      minWidth: 80,
    },
    {
      key: "categories",
      header: "Categories",
      width: 200,
      minWidth: 120,
      render: (value) =>
        Array.isArray(value) && value.length > 0 ? (
          <div className="flex gap-1 flex-wrap">
            {value.slice(0, 2).map((cat, i) => (
              <Badge key={i} variant="outline" className="text-xs">
                {cat}
              </Badge>
            ))}
            {value.length > 2 && (
              <Badge variant="outline" className="text-xs">
                +{value.length - 2}
              </Badge>
            )}
          </div>
        ) : (
          "-"
        ),
    },
    {
      key: "voice_style_id",
      header: "Voice Style",
      width: 120,
      minWidth: 100,
      render: (value) => (value ? String(value) : "-"),
    },
    {
      key: "author_username",
      header: "Author",
      width: 150,
      minWidth: 100,
      render: (value) =>
        value ? (
          <a
            href={`https://x.com/${value}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:underline"
          >
            @{String(value)}
          </a>
        ) : (
          "-"
        ),
    },
    {
      key: "error_message",
      header: "Error",
      width: 100,
      minWidth: 80,
      render: (_, row) =>
        row.error_message ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => openErrorDialog(row.error_message!)}
          >
            View Error
          </Button>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
    {
      key: "id",
      header: "Schedule ID",
      width: 280,
      minWidth: 200,
      render: (value) => (
        <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
          {String(value)}
        </code>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Schedule Runs</h1>
        <p className="text-muted-foreground">
          Post scheduling generation history
        </p>
      </div>

      <DataGrid
        data={schedules}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by user, category, or author..."
      />
      <Dialog open={errorDialogOpen} onOpenChange={setErrorDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Error Details</DialogTitle>
          </DialogHeader>
          <Textarea
            value={selectedError || ""}
            readOnly
            rows={10}
            className="font-mono text-sm"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
