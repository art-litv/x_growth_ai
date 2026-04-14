"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Users, UserPlus, Layers, Hash, Sparkles } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getClientOrganizationContext } from "@/lib/organization/client";
import type { ContentSourceTab } from "@/lib/organization/access";
import { useAdvancedOnboardingTarget } from "@/components/advanced-onboarding/advanced-onboarding-provider";

const tabs = [
  {
    name: "Authors",
    href: "/content-sources/authors",
    icon: UserPlus,
    recommended: true,
  },
  {
    name: "Communities",
    href: "/content-sources/communities",
    icon: Users,
  },
  {
    name: "Topics",
    href: "/content-sources/topics",
    icon: Layers,
  },
  {
    name: "Keywords",
    href: "/content-sources/keywords",
    icon: Hash,
  },
];

export function ContentSourcesTabs() {
  const pathname = usePathname();
  const topicsTabTarget = useAdvancedOnboardingTarget(
    "content-sources-topics-tab",
  );
  const [allowedTabs, setAllowedTabs] = useState<ContentSourceTab[] | null>(
    null,
  );

  useEffect(() => {
    getClientOrganizationContext()
      .then((context) => setAllowedTabs(context.capabilities.contentSourceTabs))
      .catch(() => setAllowedTabs(null));
  }, []);

  const visibleTabs =
    allowedTabs === null
      ? tabs
      : tabs.filter((tab) =>
          allowedTabs.includes(tab.name.toLowerCase() as ContentSourceTab),
        );

  return (
    <div className="space-y-4">
      <PageTitle
        title="Content Sources"
        description="Manage your content inspiration sources"
        infoTooltip="Configure communities, authors, topics, and keywords that inspire your content creation."
      />
      <div className="border-b">
        <nav className="-mb-px flex gap-4">
          {visibleTabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.name}
                href={tab.href}
                ref={
                  tab.href === "/content-sources/topics"
                    ? topicsTabTarget.ref
                    : undefined
                }
                onClick={
                  tab.href === "/content-sources/topics"
                    ? topicsTabTarget.onClick
                    : undefined
                }
                className={cn(
                  "flex items-center gap-2 px-1 py-3 text-sm font-medium border-b-2 transition-colors",
                  tab.href === "/content-sources/topics" &&
                    topicsTabTarget.isActive &&
                    "relative z-[70]",
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/50",
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.name}
                {"recommended" in tab && tab.recommended && (
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="text-xs">
                        Recommended - best quality content source
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
