"use client";

import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { Info, Zap } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export function ContentMachineAutopostingSwitch() {
  const supabase = createClient();
  const [enabled, setEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadSetting = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data } = await supabase
        .from("user_settings")
        .select("autoposting_enabled")
        .eq("user_id", user.id)
        .single();

      if (data) {
        setEnabled(data.autoposting_enabled || false);
      }
      setIsLoading(false);
    };

    loadSetting();
  }, [supabase]);

  const handleToggle = async (checked: boolean) => {
    setEnabled(checked);

    try {
      const response = await fetch("/api/settings/autoposting", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: checked }),
      });

      if (!response.ok) {
        throw new Error("Failed to update setting");
      }

      toast.success(
        checked
          ? "Autoposting enabled - all posts will be auto-published"
          : "Autoposting disabled - you'll get reminders before post time",
      );
    } catch (error) {
      console.error("Failed to update autoposting setting:", error);
      setEnabled(!checked);
      toast.error("Failed to update setting");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 opacity-50">
        <Zap className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Autoposting</span>
        <Switch disabled />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1.5 cursor-help">
            <Zap className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Autoposting</span>
            <Info className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[280px]">
          <p className="text-xs">
            When enabled, all scheduled posts will be automatically published to
            X at their planned times. You can override this per-post in the edit
            dialog.
          </p>
        </TooltipContent>
      </Tooltip>
      <Switch checked={enabled} onCheckedChange={handleToggle} />
    </div>
  );
}
