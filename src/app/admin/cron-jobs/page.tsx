"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";

interface CronJobRun {
  id: string;
  job_type: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  result: Record<string, unknown> | null;
  error_message: string | null;
  users_processed: number | null;
  items_affected: number | null;
}

const JOB_TYPE_LABELS: Record<string, string> = {
  "fetch-posts": "Fetch Posts",
  "generate-posts": "Generate Posts",
  "check-post-replies": "Check Replies",
  "scheduled-posts-reminder": "Post Reminder",
  "update-follower-count": "Update Followers",
  "update-post-views": "Update Views",
};

export default function AdminCronJobsPage() {
  const [cronRuns, setCronRuns] = useState<CronJobRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    failed: 0,
    running: 0,
  });
  const [selectedContent, setSelectedContent] = useState<string | null>(null);
  const [dialogTitle, setDialogTitle] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      const response = await fetch("/api/admin/cron-runs");
      if (response.ok) {
        const data = await response.json();
        setCronRuns(data.runs || []);
        setStats(data.stats);
      }
      setIsLoading(false);
    };

    fetchData();
  }, []);

  const openDialog = (title: string, content: string) => {
    setDialogTitle(title);
    setSelectedContent(content);
    setDialogOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-green-500";
      case "running":
        return "bg-blue-500";
      case "failed":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const formatDuration = (ms: number | null) => {
    if (ms === null) return "-";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  const columns: Column<CronJobRun>[] = [
    {
      key: "job_type",
      header: "Job Type",
      width: 160,
      minWidth: 120,
      render: (value) => (
        <Badge variant="outline" className="font-mono text-xs">
          {JOB_TYPE_LABELS[String(value)] || String(value)}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 100,
      minWidth: 80,
      render: (value) => (
        <Badge className={getStatusColor(String(value))}>{String(value)}</Badge>
      ),
    },
    {
      key: "started_at",
      header: "Started",
      width: 170,
      minWidth: 140,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, HH:mm:ss") : "-",
    },
    {
      key: "duration_ms",
      header: "Duration",
      width: 90,
      minWidth: 70,
      render: (value) => (
        <span className="font-mono text-sm">
          {formatDuration(value as number | null)}
        </span>
      ),
    },
    {
      key: "users_processed",
      header: "Users",
      width: 70,
      minWidth: 60,
      render: (value) => (
        <span className="font-mono">
          {value !== null ? String(value) : "-"}
        </span>
      ),
    },
    {
      key: "items_affected",
      header: "Items",
      width: 70,
      minWidth: 60,
      render: (value) => (
        <span className="font-mono">
          {value !== null ? String(value) : "-"}
        </span>
      ),
    },
    {
      key: "result",
      header: "Result",
      width: 100,
      minWidth: 80,
      render: (value) =>
        value ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => openDialog("Result", JSON.stringify(value, null, 2))}
          >
            View
          </Button>
        ) : (
          <span className="text-muted-foreground">-</span>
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
            onClick={() => openDialog("Error Details", row.error_message!)}
          >
            View
          </Button>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Cron Job Runs</h1>
        <p className="text-muted-foreground">
          History of automated job executions
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Runs
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Running
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">
              {stats.running}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Completed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">
              {stats.completed}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Failed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">
              {stats.failed}
            </div>
          </CardContent>
        </Card>
      </div>

      <DataGrid
        data={cronRuns}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by job type or status..."
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>
          <Textarea
            value={selectedContent || ""}
            readOnly
            rows={15}
            className="font-mono text-sm"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
