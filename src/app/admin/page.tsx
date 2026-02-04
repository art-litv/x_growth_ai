"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  FileText,
  Activity,
  Clock,
  Calendar,
  MessageSquare,
} from "lucide-react";

interface Stats {
  totalUsers: number;
  activeUsers: number;
  totalPosts: number;
  publishedPosts: number;
  scheduledPosts: number;
  totalActivities: number;
  totalReplies: number;
  totalScheduleRuns: number;
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    activeUsers: 0,
    totalPosts: 0,
    publishedPosts: 0,
    scheduledPosts: 0,
    totalActivities: 0,
    totalReplies: 0,
    totalScheduleRuns: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const response = await fetch("/api/admin/stats");
      if (response.ok) {
        const data = await response.json();
        setStats(data.stats);
      }
      setIsLoading(false);
    };

    fetchStats();
  }, []);

  const statCards = [
    {
      title: "Total Users",
      value: stats.totalUsers,
      subtitle: `${stats.activeUsers} onboarded`,
      icon: Users,
      color: "text-blue-500",
    },
    {
      title: "Generated Posts",
      value: stats.totalPosts,
      subtitle: `${stats.publishedPosts} published`,
      icon: FileText,
      color: "text-green-500",
    },
    {
      title: "Scheduled Posts",
      value: stats.scheduledPosts,
      subtitle: "pending/scheduled (excl. expired)",
      icon: Calendar,
      color: "text-orange-500",
    },
    {
      title: "User Activities",
      value: stats.totalActivities,
      subtitle: "total logged",
      icon: Activity,
      color: "text-purple-500",
    },
    {
      title: "Post Replies",
      value: stats.totalReplies,
      subtitle: "tracked",
      icon: MessageSquare,
      color: "text-pink-500",
    },
    {
      title: "Schedule Runs",
      value: stats.totalScheduleRuns,
      subtitle: "executed",
      icon: Clock,
      color: "text-cyan-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin Overview</h1>
        <p className="text-muted-foreground">
          System-wide statistics and metrics
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {statCards.map((card) => (
          <Card key={card.title}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.title}
              </CardTitle>
              <card.icon className={`h-4 w-4 ${card.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? "..." : card.value.toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground">{card.subtitle}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
