"use client";

import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export function AutopostingToggle() {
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
        checked ? "Autoposting enabled" : "Autoposting disabled"
      );
    } catch (error) {
      console.error("Failed to update autoposting setting:", error);
      setEnabled(!checked);
      toast.error("Failed to update setting");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-between px-3 py-2 opacity-50">
        <span className="text-sm text-muted-foreground">Autoposting</span>
        <Switch disabled />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between px-3 py-2">
      <div className="flex items-center gap-1.5">
        <span className="text-sm text-muted-foreground">Autoposting</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-[220px]">
            <p className="text-xs">
              When enabled, scheduled posts will be automatically published to X
              at their planned times
            </p>
          </TooltipContent>
        </Tooltip>
      </div>
      <Switch checked={enabled} onCheckedChange={handleToggle} />
    </div>
  );
}
