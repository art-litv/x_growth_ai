"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { MessageSquare, Send, Settings2, Bell, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/page-title";
import { useReplyGuy } from "./reply-guy-context";
import { ContentSourcePriorityDialog } from "./content-source-priority-dialog";
import { NotificationSettingsDialog } from "./notification-settings-dialog";
import { BlacklistSettingsDialog } from "./blacklist-settings-dialog";
export function ReplyGuyTabs() {
  const pathname = usePathname();
  const { queueCount, unansweredCount } = useReplyGuy();
  const [priorityDialogManuallyOpen, setPriorityDialogManuallyOpen] =
    useState(false);
  const [notificationDialogOpen, setNotificationDialogOpen] = useState(false);
  const [blacklistDialogOpen, setBlacklistDialogOpen] = useState(false);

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
  const priorityDialogOpen = priorityDialogManuallyOpen;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-end md:justify-between">
        <div className="hidden md:block">
          <PageTitle
            title="Reply Guy"
            description={activeTab.description}
            infoTooltip="Engage with posts and manage replies to grow your audience"
          />
        </div>
        <div className="flex gap-2">
          {/* Mobile: icon-only buttons */}
          <Button
            variant="outline"
            size="icon"
            className="md:hidden"
            onClick={() => setNotificationDialogOpen(true)}
          >
            <Bell className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="md:hidden"
            onClick={() => setPriorityDialogManuallyOpen(true)}
          >
            <Settings2 className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="md:hidden"
            onClick={() => setBlacklistDialogOpen(true)}
          >
            <Ban className="h-4 w-4" />
          </Button>
          {/* Desktop: all buttons with labels */}
          <Button
            variant="outline"
            size="sm"
            className="hidden md:flex gap-2"
            onClick={() => setNotificationDialogOpen(true)}
          >
            <Bell className="h-4 w-4" />
            Notifications
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="hidden md:flex gap-2"
            onClick={() => setPriorityDialogManuallyOpen(true)}
          >
            <Settings2 className="h-4 w-4" />
            Sources
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="hidden md:flex gap-2"
            onClick={() => setBlacklistDialogOpen(true)}
          >
            <Ban className="h-4 w-4" />
            Blacklist
          </Button>
        </div>
      </div>
      <div className="hidden md:flex border-b">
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

      <ContentSourcePriorityDialog
        open={priorityDialogOpen}
        onOpenChange={setPriorityDialogManuallyOpen}
      />

      <NotificationSettingsDialog
        open={notificationDialogOpen}
        onOpenChange={setNotificationDialogOpen}
      />

      <BlacklistSettingsDialog
        open={blacklistDialogOpen}
        onOpenChange={setBlacklistDialogOpen}
      />
    </div>
  );
}
