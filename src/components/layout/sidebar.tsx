"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  PenSquare,
  MessageSquare,
  Settings,
  LogOut,
  Flame,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { getStreakWithStatus } from "@/lib/supabase/queries/activities";

const navigation = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Content", href: "/content", icon: PenSquare },
  { name: "Replies", href: "/replies", icon: MessageSquare },
  { name: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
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

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <div className="flex flex-col h-full w-64 bg-card border-r">
      <div className="p-6 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">X Growth AI</h1>
        {streakData !== null && streakData.displayStreak > 0 && (
          <div
            className={cn(
              "flex items-center gap-1.5",
              streakData.todayCompleted
                ? "text-orange-500"
                : "text-muted-foreground"
            )}
          >
            <Flame
              className={cn(
                "h-5 w-5",
                streakData.todayCompleted
                  ? "fill-orange-500"
                  : "fill-muted-foreground"
              )}
            />
            <span className="font-bold">{streakData.displayStreak}</span>
          </div>
        )}
      </div>
      <nav className="flex-1 px-3 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t">
        <Button
          variant="ghost"
          className="w-full justify-start gap-3"
          onClick={handleLogout}
        >
          <LogOut className="h-5 w-5" />
          Logout
        </Button>
      </div>
    </div>
  );
}
