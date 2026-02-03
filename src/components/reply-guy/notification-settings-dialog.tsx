"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Bell, BellOff, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface NotificationSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type NotificationFrequency =
  | "default"
  | "occasionally"
  | "rare"
  | "daily"
  | "disabled";

interface FrequencyOption {
  value: NotificationFrequency;
  label: string;
  description: string;
  icon: React.ReactNode;
}

const FREQUENCY_OPTIONS: FrequencyOption[] = [
  {
    value: "default",
    label: "Hourly",
    description: "Get notified every hour with new posts",
    icon: <Bell className="h-4 w-4" />,
  },
  {
    value: "occasionally",
    label: "Bi-hourly",
    description: "Get notified every 2 hours with accumulated posts",
    icon: <Clock className="h-4 w-4" />,
  },
  {
    value: "rare",
    label: "Twice a day",
    description: "Get notified every 4 hours with accumulated posts",
    icon: <Clock className="h-4 w-4" />,
  },
  {
    value: "daily",
    label: "Once a day",
    description: "Get one daily digest with all new posts",
    icon: <Clock className="h-4 w-4" />,
  },
  {
    value: "disabled",
    label: "Disabled",
    description: "Never receive email notifications",
    icon: <BellOff className="h-4 w-4" />,
  },
];

export function NotificationSettingsDialog({
  open,
  onOpenChange,
}: NotificationSettingsDialogProps) {
  const [frequency, setFrequency] = useState<NotificationFrequency>("default");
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
        setFrequency(data.notification_frequency || "default");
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
        body: JSON.stringify({ notification_frequency: frequency }),
      });

      if (res.ok) {
        toast.success("Notification settings updated");
        onOpenChange(false);
      } else {
        toast.error("Failed to update settings");
      }
    } catch (error) {
      console.error("Failed to save notification settings:", error);
      toast.error("Failed to update settings");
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
            Email Notifications
          </DialogTitle>
          <DialogDescription>
            Choose how often you want to receive email notifications about new
            posts.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            <RadioGroup
              value={frequency}
              onValueChange={(value: string) =>
                setFrequency(value as NotificationFrequency)
              }
              className="flex flex-col gap-2"
            >
              {FREQUENCY_OPTIONS.map((option) => (
                <div
                  key={option.value}
                  className="relative flex items-start space-x-3 rounded-lg border p-3 cursor-pointer hover:bg-accent/50 transition-colors"
                  onClick={() => setFrequency(option.value)}
                >
                  {option.value === "default" && (
                    <Badge
                      variant="secondary"
                      className="absolute -top-2 -right-2 text-xs"
                    >
                      Recommended
                    </Badge>
                  )}
                  <RadioGroupItem
                    value={option.value}
                    id={option.value}
                    className="mt-0.5"
                  />
                  <div className="flex-1 space-y-1">
                    <Label
                      htmlFor={option.value}
                      className="flex items-center gap-2 font-medium cursor-pointer"
                    >
                      {option.icon}
                      {option.label}
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      {option.description}
                    </p>
                  </div>
                </div>
              ))}
            </RadioGroup>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
