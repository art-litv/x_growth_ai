"use client";

import { useEffect, useState } from "react";
import { DataGrid, Column } from "@/components/admin/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Pencil,
  Trash2,
  RotateCcw,
  Ban,
  ShieldCheck,
  ArrowLeftRight,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { PLAN_LIMITS } from "@/lib/plans/limits";
import type { PlanLimits } from "@/lib/plans/limits";
import { formatReminderSetting } from "@/lib/notifications/reminder-settings";

import { Loader } from "@/components/ui/loader";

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
  is_suspended: boolean;
  plan_limits_override: Partial<PlanLimits> | null;
  created_at: string;
  updated_at: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<User | null>(null);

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
      key: "is_suspended",
      header: "Status",
      width: 110,
      minWidth: 90,
      render: (_, row) => (
        <SuspendToggleButton
          user={row}
          onToggled={(suspended) => {
            setUsers((prev) =>
              prev.map((u) =>
                u.id === row.id ? { ...u, is_suspended: suspended } : u,
              ),
            );
          }}
        />
      ),
    },
    {
      key: "plan_limits_override",
      header: "",
      width: 44,
      minWidth: 44,
      render: (_, row) => (
        <button
          onClick={() => setEditingUser(row)}
          className="p-1 rounded hover:bg-muted transition-colors cursor-pointer"
          title="Edit limits"
        >
          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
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
      header: "Reminder",
      width: 120,
      minWidth: 100,
      render: (value) => formatReminderSetting(value as string | null),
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
      key: "onboarding_completed" as keyof User,
      header: "",
      width: 44,
      minWidth: 44,
      render: (_, row) => (
        <ResetOnboardingButton
          user={row}
          onReset={() => {
            setUsers((prev) =>
              prev.map((u) =>
                u.id === row.id ? { ...u, onboarding_completed: false } : u,
              ),
            );
          }}
        />
      ),
    },
    {
      key: "id",
      header: "",
      width: 44,
      minWidth: 44,
      render: (_, row) => <ImpersonateUserButton user={row} />,
    },
    {
      key: "delete_user",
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

      {editingUser && (
        <EditLimitsDialog
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSaved={(userId, overrides) => {
            setUsers((prev) =>
              prev.map((u) =>
                u.id === userId ? { ...u, plan_limits_override: overrides } : u,
              ),
            );
            setEditingUser(null);
          }}
        />
      )}
    </div>
  );
}

function ImpersonateUserButton({ user }: { user: User }) {
  const [loading, setLoading] = useState(false);

  async function handleImpersonate() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/impersonation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = await res.json();

      if (!res.ok || !data.url) {
        toast.error(data.error || "Failed to impersonate user");
        setLoading(false);
        return;
      }

      window.location.href = data.url;
    } catch {
      toast.error("Failed to impersonate user");
      setLoading(false);
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7 text-muted-foreground hover:text-foreground"
      disabled={loading}
      title="Impersonate user"
      onClick={handleImpersonate}
    >
      <ArrowLeftRight className="h-3.5 w-3.5" />
    </Button>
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

function ResetOnboardingButton({
  user,
  onReset,
}: {
  user: User;
  onReset: () => void;
}) {
  const [loading, setLoading] = useState(false);

  if (user.is_admin || !user.onboarding_completed) return null;

  async function handleReset() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, reset_onboarding: true }),
      });
      if (res.ok) {
        onReset();
        toast.success(`Onboarding reset for ${user.email}`);
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to reset onboarding");
      }
    } catch {
      toast.error("Failed to reset onboarding");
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
          className="h-7 w-7 text-muted-foreground hover:text-orange-500"
          disabled={loading}
          title="Reset onboarding"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset onboarding?</AlertDialogTitle>
          <AlertDialogDescription>
            Reset onboarding for <strong>{user.email}</strong>
            {user.full_name ? ` (${user.full_name})` : ""}? They will be
            redirected to the onboarding flow on their next visit.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleReset}>
            Reset Onboarding
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SuspendToggleButton({
  user,
  onToggled,
}: {
  user: User;
  onToggled: (suspended: boolean) => void;
}) {
  const [loading, setLoading] = useState(false);

  if (user.is_admin) {
    return <span className="text-muted-foreground text-xs">-</span>;
  }

  const isSuspended = user.is_suspended;

  async function handleToggle() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, is_suspended: !isSuspended }),
      });
      if (res.ok) {
        onToggled(!isSuspended);
        toast.success(
          isSuspended
            ? `Unsuspended ${user.email}`
            : `Suspended ${user.email}`,
        );
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to update suspension");
      }
    } catch {
      toast.error("Failed to update suspension");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {isSuspended ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5 text-destructive hover:text-destructive"
            disabled={loading}
          >
            <Ban className="h-3.5 w-3.5" />
            Suspended
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-destructive"
            disabled={loading}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Active
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isSuspended ? "Unsuspend user?" : "Suspend user?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isSuspended ? (
              <>
                Unsuspend <strong>{user.email}</strong>
                {user.full_name ? ` (${user.full_name})` : ""}? They will regain
                access to all API functionality.
              </>
            ) : (
              <>
                Suspend <strong>{user.email}</strong>
                {user.full_name ? ` (${user.full_name})` : ""}? They will be
                blocked from all API routes. Their data will be preserved.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleToggle}
            className={
              isSuspended
                ? ""
                : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            }
          >
            {isSuspended ? "Unsuspend" : "Suspend"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const PLAN_COLORS: Record<string, string> = {
  basic: "text-blue-600 dark:text-blue-400",
  test: "text-sky-600 dark:text-sky-400",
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
          <SelectItem value="test">
            <span className={PLAN_COLORS.test}>Test</span>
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

const NUMBER_LIMIT_FIELDS: { key: keyof PlanLimits; label: string }[] = [
  { key: "maxAuthors", label: "Max Authors" },
  { key: "maxCommunities", label: "Max Communities" },
  { key: "maxTopics", label: "Max Topics" },
  { key: "maxPostsPerMonth", label: "Max Posts / Month" },
  { key: "maxReplyRegensPerPost", label: "Reply Regens / Post" },
  { key: "maxPostRegensPerPost", label: "Post Regens / Post" },
  { key: "maxDailyReplyGuyPosts", label: "Daily Reply Guy Posts" },
  { key: "maxContentSources", label: "Max Content Sources" },
];

const BOOLEAN_LIMIT_FIELDS: { key: keyof PlanLimits; label: string }[] = [
  { key: "allowImages", label: "Allow Images" },
  { key: "allowAutoposting", label: "Allow Autoposting" },
  { key: "allowForceRefresh", label: "Allow Force Refresh" },
  { key: "allowRespondToAll", label: "Allow Respond to All" },
  { key: "allowNotificationsAll", label: "Allow All Notifications" },
  { key: "allowAiInsights", label: "Allow AI Insights" },
  { key: "allowBusinessDocs", label: "Allow Business Docs" },
];

function EditLimitsDialog({
  user,
  onClose,
  onSaved,
}: {
  user: User;
  onClose: () => void;
  onSaved: (userId: string, overrides: Partial<PlanLimits> | null) => void;
}) {
  const baseLimits = PLAN_LIMITS.max;
  const existing = user.plan_limits_override ?? {};

  const [overrides, setOverrides] = useState<Record<string, number | boolean>>(
    () => {
      const init: Record<string, number | boolean> = {};
      for (const f of NUMBER_LIMIT_FIELDS) {
        init[f.key] =
          (existing as Record<string, number | boolean>)[f.key] ??
          (baseLimits[f.key] as number);
      }
      for (const f of BOOLEAN_LIMIT_FIELDS) {
        init[f.key] =
          (existing as Record<string, number | boolean>)[f.key] ??
          (baseLimits[f.key] as boolean);
      }
      return init;
    },
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Only include fields that differ from base plan
      const diff: Record<string, number | boolean> = {};
      for (const f of NUMBER_LIMIT_FIELDS) {
        if (overrides[f.key] !== (baseLimits[f.key] as number)) {
          diff[f.key] = overrides[f.key];
        }
      }
      for (const f of BOOLEAN_LIMIT_FIELDS) {
        if (overrides[f.key] !== (baseLimits[f.key] as boolean)) {
          diff[f.key] = overrides[f.key];
        }
      }

      const payload = Object.keys(diff).length > 0 ? diff : null;

      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          plan_limits_override: payload,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save");
      }

      onSaved(user.id, payload);
      toast.success("Limits updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save limits");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    const init: Record<string, number | boolean> = {};
    for (const f of NUMBER_LIMIT_FIELDS) {
      init[f.key] = baseLimits[f.key] as number;
    }
    for (const f of BOOLEAN_LIMIT_FIELDS) {
      init[f.key] = baseLimits[f.key] as boolean;
    }
    setOverrides(init);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base">
            Edit Limits — {user.full_name || user.email}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-5 py-2 pr-1">
          {/* Number fields */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Numeric Limits
            </h4>
            <div className="grid grid-cols-2 gap-3">
              {NUMBER_LIMIT_FIELDS.map((f) => {
                const isOverridden =
                  overrides[f.key] !== (baseLimits[f.key] as number);
                return (
                  <div key={f.key} className="space-y-1">
                    <Label
                      className={`text-xs ${isOverridden ? "text-amber-500 font-semibold" : ""}`}
                    >
                      {f.label}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={overrides[f.key] as number}
                      onChange={(e) =>
                        setOverrides((prev) => ({
                          ...prev,
                          [f.key]: parseInt(e.target.value) || 0,
                        }))
                      }
                      className="h-8 text-sm" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Boolean fields */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Feature Flags
            </h4>
            <div className="space-y-2">
              {BOOLEAN_LIMIT_FIELDS.map((f) => {
                const isOverridden =
                  overrides[f.key] !== (baseLimits[f.key] as boolean);
                return (
                  <div
                    key={f.key}
                    className="flex items-center justify-between"
                  >
                    <Label
                      className={`text-sm ${isOverridden ? "text-amber-500 font-semibold" : ""}`}
                    >
                      {f.label}
                    </Label>
                    <Switch
                      checked={overrides[f.key] as boolean}
                      onCheckedChange={(checked) =>
                        setOverrides((prev) => ({
                          ...prev,
                          [f.key]: checked,
                        }))
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between gap-2 pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="text-xs"
          >
            Reset to defaults
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={isSaving}>
              {isSaving && (
                <Loader className="h-3.5 w-3.5 mr-1.5" />
              )}
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
