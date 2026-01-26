"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Users, UserPlus, Layers, Hash } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

const tabs = [
  {
    name: "Communities",
    href: "/content-sources/communities",
    icon: Users,
  },
  {
    name: "Authors",
    href: "/content-sources/authors",
    icon: UserPlus,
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

  return (
    <div className="space-y-4">
      <PageTitle
        title="Content Sources"
        description="Manage your content inspiration sources"
        infoTooltip="Configure communities, authors, topics, and keywords that inspire your content creation."
      />
      <div className="border-b">
        <nav className="-mb-px flex gap-4">
          {tabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.name}
                href={tab.href}
                className={cn(
                  "flex items-center gap-2 px-1 py-3 text-sm font-medium border-b-2 transition-colors",
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/50",
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.name}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
