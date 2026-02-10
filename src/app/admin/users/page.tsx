"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";

interface User {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  twitter_username: string | null;
  twitter_name: string | null;
  twitter_id: string | null;
  timezone: string;
  onboarding_completed: boolean;
  is_admin: boolean;
  is_blue_verified: boolean;
  twitter_character_limit: number;
  notification_frequency: string;
  subscription_plan: string;
  subscription_status: string;
  created_at: string;
  updated_at: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchUsers = async () => {
      const response = await fetch("/api/admin/users");
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
      setIsLoading(false);
    };

    fetchUsers();
  }, []);

  const columns: Column<User>[] = [
    {
      key: "avatar_url",
      header: "",
      width: 50,
      minWidth: 50,
      render: (_, row) => (
        <Avatar className="h-8 w-8">
          <AvatarImage src={row.avatar_url || undefined} />
          <AvatarFallback>
            {(row.full_name || row.email || "U").charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ),
    },
    {
      key: "email",
      header: "Email",
      width: 220,
      minWidth: 150,
    },
    {
      key: "full_name",
      header: "Name",
      width: 150,
      minWidth: 100,
    },
    {
      key: "twitter_username",
      header: "Twitter",
      width: 130,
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
      key: "onboarding_completed",
      header: "Onboarded",
      width: 100,
      minWidth: 80,
      render: (value) => (
        <Badge variant={value ? "default" : "secondary"}>
          {value ? "Yes" : "No"}
        </Badge>
      ),
    },
    {
      key: "is_admin",
      header: "Admin",
      width: 80,
      minWidth: 70,
      render: (value) =>
        value ? (
          <Badge variant="destructive">Admin</Badge>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
    {
      key: "is_blue_verified",
      header: "Blue",
      width: 80,
      minWidth: 70,
      render: (value) =>
        value ? (
          <Badge className="bg-blue-500">✓</Badge>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
    {
      key: "subscription_plan",
      header: "Plan",
      width: 140,
      minWidth: 120,
      render: (value, row) => (
        <PlanSelect
          userId={row.id}
          currentPlan={String(value || "basic")}
          isAdmin={row.is_admin}
          onPlanChanged={(newPlan) => {
            setUsers((prev) =>
              prev.map((u) =>
                u.id === row.id ? { ...u, subscription_plan: newPlan } : u,
              ),
            );
          }}
        />
      ),
    },
    {
      key: "twitter_character_limit",
      header: "Char Limit",
      width: 90,
      minWidth: 80,
    },
    {
      key: "timezone",
      header: "Timezone",
      width: 140,
      minWidth: 100,
    },
    {
      key: "notification_frequency",
      header: "Notifications",
      width: 120,
      minWidth: 100,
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
      key: "updated_at",
      header: "Updated",
      width: 160,
      minWidth: 120,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Users</h1>
        <p className="text-muted-foreground">
          All registered users ({users.length} total)
        </p>
      </div>

      <DataGrid
        data={users}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by email, name, or twitter..."
      />
    </div>
  );
}

const PLAN_COLORS: Record<string, string> = {
  basic: "text-blue-600 dark:text-blue-400",
  premium: "text-amber-600 dark:text-amber-400",
  enterprise: "text-purple-600 dark:text-purple-400",
};

function PlanSelect({
  userId,
  currentPlan,
  isAdmin,
  onPlanChanged,
}: {
  userId: string;
  currentPlan: string;
  isAdmin: boolean;
  onPlanChanged: (plan: string) => void;
}) {
  const [loading, setLoading] = useState(false);

  async function handleChange(newPlan: string) {
    if (newPlan === currentPlan) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, subscription_plan: newPlan }),
      });
      if (res.ok) {
        onPlanChanged(newPlan);
        toast.success(`Plan updated to ${newPlan}`);
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to update plan");
      }
    } catch {
      toast.error("Failed to update plan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      {isAdmin && (
        <Badge
          variant="outline"
          className="text-[10px] px-1 py-0 border-red-500 text-red-500"
        >
          ∞
        </Badge>
      )}
      <Select
        value={currentPlan}
        onValueChange={handleChange}
        disabled={loading}
      >
        <SelectTrigger className="h-7 w-[100px] text-xs border-dashed">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="basic">
            <span className={PLAN_COLORS.basic}>Basic</span>
          </SelectItem>
          <SelectItem value="premium">
            <span className={PLAN_COLORS.premium}>Premium</span>
          </SelectItem>
          <SelectItem value="enterprise">
            <span className={PLAN_COLORS.enterprise}>Enterprise</span>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
