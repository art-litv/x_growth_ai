"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { MessageSquare, Send } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

interface ReplyGuyTabsProps {
  queueCount: number;
  unansweredCount: number;
}

export function ReplyGuyTabs({
  queueCount,
  unansweredCount,
}: ReplyGuyTabsProps) {
  const pathname = usePathname();

  const tabs = [
    {
      name: "New Posts",
      href: "/reply-guy/new-posts",
      icon: MessageSquare,
      description: "Find and reply to new posts from your sources",
      count: queueCount,
    },
    {
      name: "My Replies",
      href: "/reply-guy/my-replies",
      icon: Send,
      description: "Manage replies to your own posts",
      count: unansweredCount,
    },
  ];

  const activeTab =
    tabs.find(
      (tab) => pathname === tab.href || pathname.startsWith(tab.href + "/"),
    ) || tabs[0];

  return (
    <div className="space-y-4">
      <PageTitle
        title="Reply Guy"
        description={activeTab.description}
        infoTooltip="Engage with posts and manage replies to grow your audience"
      />
      <div className="flex border-b">
        {tabs.map((tab) => {
          const isActive =
            pathname === tab.href || pathname.startsWith(tab.href + "/");
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors",
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/50",
              )}
            >
              <tab.icon className="h-4 w-4" />
              {tab.name}
              {tab.count > 0 && (
                <span className="flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-medium rounded-full bg-primary/10 text-primary">
                  {tab.count}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
