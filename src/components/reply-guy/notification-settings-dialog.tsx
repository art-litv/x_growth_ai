"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Bell, Clock } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_REMINDER_TIME,
  MAX_REMINDER_TIME,
  MIN_REMINDER_TIME,
} from "@/lib/notifications/reminder-settings";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface NotificationSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotificationSettingsDialog({
  open,
  onOpenChange,
}: NotificationSettingsDialogProps) {
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState(DEFAULT_REMINDER_TIME);
  const [timezone, setTimezone] = useState("UTC");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      loadSettings();
    }
  }, [open]);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/user/notification-settings");
      if (res.ok) {
        const data = await res.json();
        setReminderTime(data.notification_time || DEFAULT_REMINDER_TIME);
        setRemindersEnabled(data.notifications_enabled !== false);
        setTimezone(data.timezone || "UTC");
      }
    } catch (error) {
      console.error("Failed to load notification settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/user/notification-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notification_time: reminderTime,
          notifications_enabled: remindersEnabled,
        }),
      });

      if (res.ok) {
        toast.success("Reminder settings updated");
        onOpenChange(false);
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || "Failed to update reminder settings");
      }
    } catch (error) {
      console.error("Failed to save notification settings:", error);
      toast.error("Failed to update reminder settings");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Email Reminders
          </DialogTitle>
          <DialogDescription>
            Pick one reminder time in your timezone. Commeta will send it
            between 09:00 and 22:00 so you can check new posts and stay on
            track with your daily goals.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <OrbitLoader className="h-6 w-6 text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border p-4 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <Label
                    htmlFor="email-reminders-enabled"
                    className="flex items-center gap-2 font-medium"
                  >
                    <Bell className="h-4 w-4" />
                    Enable email reminders
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Reminders are sent using your timezone: {timezone}
                  </p>
                </div>
                <Switch
                  id="email-reminders-enabled"
                  checked={remindersEnabled}
                  onCheckedChange={setRemindersEnabled}
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="reminder-time"
                  className="flex items-center gap-2 font-medium"
                >
                  <Clock className="h-4 w-4" />
                  Reminder time
                </Label>
                <Input
                  id="reminder-time"
                  type="time"
                  min={MIN_REMINDER_TIME}
                  max={MAX_REMINDER_TIME}
                  step={60}
                  value={reminderTime}
                  onChange={(event) => setReminderTime(event.target.value)}
                  disabled={!remindersEnabled}
                />
                <p className="text-sm text-muted-foreground">
                  Default is 12:00. The latest allowed time is 22:00.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <OrbitLoader className="h-4 w-4 mr-2" />}
                Save
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
