"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Trash2 } from "lucide-react";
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
    {
      key: "id",
      header: "",
      width: 50,
      minWidth: 50,
      render: (_, row) => (
        <DeleteUserButton
          user={row}
          onDeleted={() => {
            setUsers((prev) => prev.filter((u) => u.id !== row.id));
          }}
        />
      ),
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

function DeleteUserButton({
  user,
  onDeleted,
}: {
  user: User;
  onDeleted: () => void;
}) {
  const [loading, setLoading] = useState(false);

  if (user.is_admin) return null;

  async function handleDelete() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      if (res.ok) {
        onDeleted();
        toast.success(`Deleted ${user.email}`);
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete user");
      }
    } catch {
      toast.error("Failed to delete user");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          disabled={loading}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete user?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete{" "}
            <strong>{user.email}</strong>
            {user.full_name ? ` (${user.full_name})` : ""} and remove their
            auth account. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const PLAN_COLORS: Record<string, string> = {
  basic: "text-blue-600 dark:text-blue-400",
  pro: "text-amber-600 dark:text-amber-400",
  max: "text-purple-600 dark:text-purple-400",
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
          <SelectItem value="pro">
            <span className={PLAN_COLORS.pro}>Pro</span>
          </SelectItem>
          <SelectItem value="max">
            <span className={PLAN_COLORS.max}>Max</span>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
