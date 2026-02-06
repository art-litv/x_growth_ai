"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { Bug, Lightbulb, HelpCircle } from "lucide-react";
import { toast } from "sonner";

interface FeedbackItem {
  id: string;
  user_id: string | null;
  type: "bug" | "feature" | "other";
  title: string;
  description: string | null;
  page_url: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  users: {
    email: string | null;
    full_name: string | null;
    twitter_username: string | null;
  } | null;
}

const STATUS_OPTIONS = [
  "new",
  "reviewed",
  "planned",
  "in_progress",
  "resolved",
  "closed",
] as const;

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500",
  reviewed: "bg-yellow-500",
  planned: "bg-purple-500",
  in_progress: "bg-orange-500",
  resolved: "bg-green-500",
  closed: "bg-gray-500",
};

const TYPE_CONFIG = {
  bug: { icon: Bug, color: "text-red-500", label: "Bug" },
  feature: { icon: Lightbulb, color: "text-amber-500", label: "Feature" },
  other: { icon: HelpCircle, color: "text-blue-500", label: "Other" },
};

export default function AdminFeedbackPage() {
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchFeedback = async () => {
      const response = await fetch("/api/admin/feedback");
      if (response.ok) {
        const data = await response.json();
        setFeedback(data.feedback || []);
      }
      setIsLoading(false);
    };

    fetchFeedback();
  }, []);

  const handleStatusChange = async (id: string, newStatus: string) => {
    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: newStatus }),
      });

      if (!res.ok) throw new Error("Failed to update status");

      setFeedback((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: newStatus } : item,
        ),
      );
      toast.success("Status updated");
    } catch {
      toast.error("Failed to update status");
    }
  };

  const columns: Column<FeedbackItem>[] = [
    {
      key: "type",
      header: "Type",
      width: 110,
      minWidth: 90,
      render: (value) => {
        const config = TYPE_CONFIG[value as keyof typeof TYPE_CONFIG];
        if (!config) return String(value);
        const Icon = config.icon;
        return (
          <div className="flex items-center gap-1.5">
            <Icon className={`h-4 w-4 ${config.color}`} />
            <span className="text-sm">{config.label}</span>
          </div>
        );
      },
    },
    {
      key: "title",
      header: "Title",
      width: 250,
      minWidth: 150,
    },
    {
      key: "description",
      header: "Description",
      width: 300,
      minWidth: 150,
      render: (value) =>
        value ? (
          <span className="text-sm text-muted-foreground line-clamp-2">
            {String(value)}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
    {
      key: "users",
      header: "User",
      width: 180,
      minWidth: 120,
      render: (_, row) => {
        const u = row.users;
        if (!u) return <span className="text-muted-foreground">-</span>;
        return (
          <div className="text-sm">
            <div>{u.full_name || u.email || "-"}</div>
            {u.twitter_username && (
              <div className="text-xs text-muted-foreground">
                @{u.twitter_username}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: 150,
      minWidth: 130,
      render: (value, row) => (
        <Select
          value={String(value)}
          onValueChange={(v) => handleStatusChange(row.id, v)}
        >
          <SelectTrigger className="h-8 w-[130px]">
            <SelectValue>
              <div className="flex items-center gap-2">
                <div
                  className={`h-2 w-2 rounded-full ${STATUS_COLORS[String(value)] || "bg-gray-500"}`}
                />
                <span className="capitalize text-sm">
                  {String(value).replace("_", " ")}
                </span>
              </div>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                <div className="flex items-center gap-2">
                  <div
                    className={`h-2 w-2 rounded-full ${STATUS_COLORS[s]}`}
                  />
                  <span className="capitalize">{s.replace("_", " ")}</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ),
    },
    {
      key: "page_url",
      header: "Page",
      width: 160,
      minWidth: 100,
      render: (value) =>
        value ? (
          <span className="text-xs text-muted-foreground truncate block max-w-[150px]">
            {(() => {
              try {
                return new URL(String(value)).pathname;
              } catch {
                return String(value);
              }
            })()}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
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
  ];

  const newCount = feedback.filter((f) => f.status === "new").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Feedback</h1>
        <p className="text-muted-foreground">
          User feedback and bug reports ({feedback.length} total
          {newCount > 0 && (
            <>
              {" "}
              · <Badge className="bg-blue-500">{newCount} new</Badge>
            </>
          )}
          )
        </p>
      </div>

      <DataGrid
        data={feedback}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by title, description, or user..."
      />
    </div>
  );
}
