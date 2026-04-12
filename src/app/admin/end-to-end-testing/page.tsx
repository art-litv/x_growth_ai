"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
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
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TestTubeDiagonal, Trash2 } from "lucide-react";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface TestUser {
  id: string;
  email: string;
  full_name: string | null;
  onboarding_completed: boolean;
  subscription_plan: string;
  is_suspended: boolean;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export default function AdminEndToEndTestingPage() {
  const [users, setUsers] = useState<TestUser[]>([]);
  const [sharedPassword, setSharedPassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      const response = await fetch("/api/admin/test-users");

      if (response.ok) {
        const data = await response.json();
        setUsers(data.users ?? []);
        setSharedPassword(data.sharedPassword ?? "");
      } else {
        toast.error("Failed to load test users");
      }

      setIsLoading(false);
    };

    fetchUsers();
  }, []);

  const columns: Column<TestUser>[] = [
    {
      key: "email",
      header: "Email",
      width: 260,
      minWidth: 220,
    },
    {
      key: "full_name",
      header: "Name",
      width: 180,
      minWidth: 140,
      render: (value) => (value ? String(value) : "-"),
    },
    {
      key: "subscription_plan",
      header: "Plan",
      width: 100,
      minWidth: 80,
      render: (value) => (
        <Badge variant="outline" className="uppercase">
          {String(value || "max")}
        </Badge>
      ),
    },
    {
      key: "onboarding_completed",
      header: "Onboarded",
      width: 120,
      minWidth: 100,
      render: (value) => (
        <Badge variant={value ? "default" : "secondary"}>
          {value ? "Yes" : "No"}
        </Badge>
      ),
    },
    {
      key: "is_suspended",
      header: "Status",
      width: 120,
      minWidth: 100,
      render: (value) => (
        <Badge variant={value ? "destructive" : "outline"}>
          {value ? "Suspended" : "Active"}
        </Badge>
      ),
    },
    {
      key: "timezone",
      header: "Timezone",
      width: 100,
      minWidth: 90,
    },
    {
      key: "created_at",
      header: "Created",
      width: 160,
      minWidth: 130,
      render: (value) =>
        value ? format(new Date(String(value)), "MMM d, yyyy HH:mm") : "-",
    },
    {
      key: "id",
      header: "",
      width: 60,
      minWidth: 60,
      render: (_, row) => (
        <DeleteTestUserButton
          user={row}
          onDeleted={() => {
            setUsers((prev) => prev.filter((user) => user.id !== row.id));
          }}
        />
      ),
    },
  ];

  async function handleCreateTestUser() {
    setIsCreating(true);

    try {
      const response = await fetch("/api/admin/test-users", {
        method: "POST",
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to create test user");
      }

      setUsers((prev) => [data.user, ...prev]);
      setSharedPassword(data.credentials?.password || sharedPassword);
      toast.success(`Created ${data.credentials?.email || "test user"}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create test user",
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold">End-to-end Testing</h1>
          <p className="text-muted-foreground">
            Dedicated test accounts for future Playwright coverage. These users
            are excluded from the main Users tab.
          </p>
        </div>

        <Button
          onClick={handleCreateTestUser}
          disabled={isCreating}
          className="font-mono self-start"
        >
          {isCreating ? (
            <OrbitLoader className="h-4 w-4" />
          ) : (
            <TestTubeDiagonal className="h-4 w-4" />
          )}
          create-test-user
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Shared Password</CardTitle>
            <CardDescription>
              Every generated test user gets the same known password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border bg-muted/40 px-4 py-3 font-mono text-sm">
              {sharedPassword || "Loading..."}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Provisioning Pattern</CardTitle>
            <CardDescription>
              New accounts are created on the `max` plan with onboarding reset
              and timezone pinned to `UTC`.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Email pattern: `e2e-test-user-001@example.com`</p>
            <p>Current test users: {users.length}</p>
          </CardContent>
        </Card>
      </div>

      <DataGrid
        data={users}
        columns={columns}
        isLoading={isLoading}
        pageSize={25}
        searchPlaceholder="Search by email or name..."
      />
    </div>
  );
}

function DeleteTestUserButton({
  user,
  onDeleted,
}: {
  user: TestUser;
  onDeleted: () => void;
}) {
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    setLoading(true);

    try {
      const response = await fetch("/api/admin/test-users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete test user");
      }

      onDeleted();
      toast.success(`Deleted ${user.email}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete test user",
      );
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
          <AlertDialogTitle>Delete test user?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently remove <strong>{user.email}</strong> and its
            auth account.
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
