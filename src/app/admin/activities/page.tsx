"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

interface Activity {
  id: string;
  user_id: string;
  activity_type: string;
  reference_id: string | null;
  tags: string[] | null;
  activity_date: string;
  created_at: string;
  user_email?: string;
}

export default function AdminActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchActivities = async () => {
      const response = await fetch("/api/admin/activities");
      if (response.ok) {
        const data = await response.json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data.activities || []).map((a: any) => ({
          ...a,
          user_email: a.users?.email || "-",
        }));
        setActivities(mapped);
      }
      setIsLoading(false);
    };

    fetchActivities();
  }, []);

  const getActivityColor = (type: string) => {
    switch (type) {
      case "like":
        return "bg-pink-500";
      case "comment":
        return "bg-blue-500";
      case "post":
        return "bg-green-500";
      case "reply":
        return "bg-purple-500";
      default:
        return "bg-gray-500";
    }
  };

  const columns: Column<Activity>[] = [
    {
      key: "user_email",
      header: "User",
      width: 220,
      minWidth: 150,
    },
    {
      key: "activity_type",
      header: "Type",
      width: 120,
      minWidth: 100,
      render: (value) => (
        <Badge className={getActivityColor(String(value))}>
          {String(value)}
        </Badge>
      ),
    },
    {
      key: "reference_id",
      header: "Reference ID",
      width: 200,
      minWidth: 150,
      render: (value) =>
        value ? (
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
            {String(value).substring(0, 20)}...
          </code>
        ) : (
          "-"
        ),
    },
    {
      key: "tags",
      header: "Tags",
      width: 200,
      minWidth: 120,
      render: (value) =>
        Array.isArray(value) && value.length > 0 ? (
          <div className="flex gap-1 flex-wrap">
            {value.slice(0, 3).map((tag, i) => (
              <Badge key={i} variant="outline" className="text-xs">
                {tag}
              </Badge>
            ))}
            {value.length > 3 && (
              <Badge variant="outline" className="text-xs">
                +{value.length - 3}
              </Badge>
            )}
          </div>
        ) : (
          "-"
        ),
    },
    {
      key: "activity_date",
      header: "Activity Date",
      width: 130,
      minWidth: 100,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy") : "-",
    },
    {
      key: "created_at",
      header: "Created At",
      width: 160,
      minWidth: 120,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
    },
    {
      key: "user_id",
      header: "User ID",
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
        <h1 className="text-2xl font-bold">User Activities</h1>
        <p className="text-muted-foreground">
          Activity log across all users (showing last 500)
        </p>
      </div>

      <DataGrid
        data={activities}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by user, type, or reference..."
      />
    </div>
  );
}
