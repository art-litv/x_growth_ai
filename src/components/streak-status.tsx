"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { getStreakWithStatus } from "@/lib/supabase/queries/activities";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";

export function StreakStatus() {
  const supabase = createClient();

  const [streakData, setStreakData] = useState<{
    displayStreak: number;
    todayCompleted: boolean;
  } | null>(null);

  useEffect(() => {
    const loadStreak = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      try {
        const streak = await getStreakWithStatus(supabase, user.id);
        setStreakData({
          displayStreak: streak.displayStreak,
          todayCompleted: streak.todayCompleted,
        });
      } catch (error) {
        console.error("Failed to load streak", error);
      }
    };

    loadStreak();
  }, [supabase]);

  if (!streakData || streakData.displayStreak === 0) {
    return null;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={cn(
            "flex items-center gap-[3px] cursor-default",
            streakData.todayCompleted
              ? "text-orange-500"
              : "text-gray-300 dark:text-gray-600",
          )}
        >
          <Flame
            className={cn(
              "h-5 w-5",
              streakData.todayCompleted
                ? "fill-orange-500"
                : "fill-gray-300 dark:fill-gray-600",
            )}
          />
          <span className="font-bold">{streakData.displayStreak}</span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p>
          You&apos;ve met your goals for {streakData.displayStreak}{" "}
          {streakData.displayStreak === 1 ? "day" : "days"} — keep it up!
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
