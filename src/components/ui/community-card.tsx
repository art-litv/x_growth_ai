"use client";

import { cn } from "@/lib/utils";
import { Check, Minus, Users } from "lucide-react";
import Image from "next/image";

export interface CommunityCardData {
  id: string;
  name: string;
  description?: string | null;
  banner_url?: string | null;
  member_count?: number;
  twitter_community_id?: string;
}

function formatMemberCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return count.toString();
}

export function CommunityCard({
  community,
  isSelected,
  onClick,
  showUnfollow,
  onUnfollow,
}: {
  community: CommunityCardData;
  isSelected?: boolean;
  onClick?: () => void;
  showUnfollow?: boolean;
  onUnfollow?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={cn(
        "relative flex flex-col rounded-xl border overflow-hidden transition-all text-left w-full",
        onClick && "cursor-pointer",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50",
      )}
    >
      <div className="relative h-28 w-full bg-muted">
        {community.banner_url ? (
          <Image
            src={community.banner_url}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5">
            <Users className="h-6 w-6 text-muted-foreground/50" />
          </div>
        )}
        {isSelected && (
          <div className="absolute top-2 right-2 h-5 w-5 bg-primary rounded-full flex items-center justify-center">
            <Check className="h-3 w-3 text-primary-foreground" />
          </div>
        )}
        {showUnfollow && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onUnfollow?.();
            }}
            className="absolute top-2 right-2 h-5 w-5 bg-muted-foreground/80 rounded-full flex items-center justify-center hover:bg-muted-foreground transition-colors cursor-pointer"
          >
            <Minus className="h-3 w-3 text-background" />
          </button>
        )}
      </div>

      <div className="p-4 space-y-1">
        <h4 className="font-medium text-sm line-clamp-1">{community.name}</h4>
        {community.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {community.description}
          </p>
        )}
        {community.member_count !== undefined && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="h-3 w-3" />
            <span>{formatMemberCount(community.member_count)} members</span>
          </div>
        )}
      </div>
    </div>
  );
}
