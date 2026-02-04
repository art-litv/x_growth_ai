"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

interface Post {
  id: string;
  user_id: string;
  title: string | null;
  content: string;
  status: string;
  twitter_post_id: string | null;
  published_at: string | null;
  created_at: string;
  user_email?: string;
}

export default function AdminPostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchPosts = async () => {
      const response = await fetch("/api/admin/posts");
      if (response.ok) {
        const data = await response.json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data.posts || []).map((p: any) => ({
          ...p,
          user_email: p.users?.email || "-",
        }));
        setPosts(mapped);
      }
      setIsLoading(false);
    };

    fetchPosts();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "published":
        return "bg-green-500";
      case "scheduled":
        return "bg-blue-500";
      case "draft":
        return "bg-gray-500";
      case "failed":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const columns: Column<Post>[] = [
    {
      key: "user_email",
      header: "User",
      width: 200,
      minWidth: 150,
    },
    {
      key: "title",
      header: "Title",
      width: 200,
      minWidth: 150,
      render: (value) =>
        value ? (
          String(value)
        ) : (
          <span className="text-muted-foreground italic">No title</span>
        ),
    },
    {
      key: "content",
      header: "Content",
      width: 300,
      minWidth: 200,
      render: (value) => (
        <span className="line-clamp-2 text-sm">
          {String(value).substring(0, 100)}
          {String(value).length > 100 && "..."}
        </span>
      ),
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
      key: "twitter_post_id",
      header: "Tweet ID",
      width: 180,
      minWidth: 140,
      render: (value) =>
        value ? (
          <a
            href={`https://x.com/i/web/status/${value}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:underline text-xs"
          >
            {String(value).substring(0, 15)}...
          </a>
        ) : (
          "-"
        ),
    },
    {
      key: "published_at",
      header: "Published",
      width: 160,
      minWidth: 120,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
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
      key: "id",
      header: "Post ID",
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
        <h1 className="text-2xl font-bold">Generated Posts</h1>
        <p className="text-muted-foreground">
          All generated posts across users (showing last 500)
        </p>
      </div>

      <DataGrid
        data={posts}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by user, title, or content..."
      />
    </div>
  );
}
