"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  Activity,
  FileText,
  Clock,
  ArrowLeft,
  Cog,
  MessageSquarePlus,
  Mail,
  DollarSign,
  TestTubeDiagonal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeLogo } from "@/components/ui/theme-logo";

const adminNavigation = [
  { name: "Overview", href: "/admin", icon: LayoutDashboard },
  { name: "Users", href: "/admin/users", icon: Users },
  {
    name: "End-to-end Testing",
    href: "/admin/end-to-end-testing",
    icon: TestTubeDiagonal,
  },
  { name: "Activities", href: "/admin/activities", icon: Activity },
  { name: "Posts", href: "/admin/posts", icon: FileText },
  { name: "Schedules", href: "/admin/schedules", icon: Clock },
  { name: "Cron Jobs", href: "/admin/cron-jobs", icon: Cog },
  { name: "Feedback", href: "/admin/feedback", icon: MessageSquarePlus },
  { name: "Emails", href: "/admin/emails", icon: Mail },
  { name: "Pricing", href: "/admin/pricing-benchmark", icon: DollarSign },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="flex flex-col h-full w-56 bg-card border-r shrink-0">
      <div className="p-4 border-b space-y-3">
        <ThemeLogo width={120} height={30} />
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-destructive/10 flex items-center justify-center">
            <Cog className="h-3.5 w-3.5 text-destructive" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            Admin Panel
          </p>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {adminNavigation.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(item.href));

          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t">
        <Button
          variant="ghost"
          className="w-full justify-start gap-3"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to App
        </Button>
      </div>
    </div>
  );
}
