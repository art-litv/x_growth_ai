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

interface PostQueue {
  id: string;
  user_id: string;
  post_id: string;
  scheduled_for: string;
  status: string;
  created_at: string;
  error_message: string | null;
  user_email?: string;
}

export default function AdminCronJobsPage() {
  const [postQueue, setPostQueue] = useState<PostQueue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({
    pending: 0,
    scheduled: 0,
    completed: 0,
    failed: 0,
  });
  const [selectedError, setSelectedError] = useState<string | null>(null);
  const [errorDialogOpen, setErrorDialogOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      const response = await fetch("/api/admin/queue");
      if (response.ok) {
        const data = await response.json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data.queue || []).map((q: any) => ({
          ...q,
          user_email: q.users?.email || "-",
        }));
        setPostQueue(mapped);
        setStats(data.stats);
      }
      setIsLoading(false);
    };

    fetchData();
  }, []);

  const openErrorDialog = (errorMessage: string) => {
    setSelectedError(errorMessage);
    setErrorDialogOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-green-500";
      case "scheduled":
        return "bg-blue-500";
      case "pending":
        return "bg-yellow-500";
      case "failed":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const columns: Column<PostQueue>[] = [
    {
      key: "user_email",
      header: "User",
      width: 200,
      minWidth: 150,
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      minWidth: 90,
      render: (value) => (
        <Badge className={getStatusColor(String(value))}>{String(value)}</Badge>
      ),
    },
    {
      key: "scheduled_for",
      header: "Scheduled For",
      width: 180,
      minWidth: 140,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
    },
    {
      key: "post_id",
      header: "Post ID",
      width: 280,
      minWidth: 200,
      render: (value) => (
        <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
          {String(value)}
        </code>
      ),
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
      header: "Queue ID",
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
        <h1 className="text-2xl font-bold">Cron Jobs & Post Queue</h1>
        <p className="text-muted-foreground">
          Scheduled posts and automation queue
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pending
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-500">
              {stats.pending}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Scheduled
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">
              {stats.scheduled}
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
        data={postQueue}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by user or status..."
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
