"use client";

import { cn } from "@/lib/utils";
import { Minus } from "lucide-react";

export interface AuthorCardData {
  id: string;
  username: string;
  name: string;
  avatar_url?: string | null;
  description?: string | null;
  followers_count?: number;
}

function formatFollowerCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return count.toString();
}

export function AuthorCard({
  author,
  isSelected,
  onClick,
  showRemove,
  onRemove,
}: {
  author: AuthorCardData;
  isSelected?: boolean;
  onClick?: () => void;
  showRemove?: boolean;
  onRemove?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={cn(
        "relative flex flex-col rounded-xl border p-3 transition-all text-left w-full",
        onClick && "cursor-pointer",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50",
      )}
    >
      {showRemove && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          className="absolute top-2 right-2 h-5 w-5 bg-muted-foreground/80 rounded-full flex items-center justify-center hover:bg-muted-foreground transition-colors cursor-pointer"
        >
          <Minus className="h-3 w-3 text-background" />
        </button>
      )}

      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted flex-shrink-0">
          {author.avatar_url ? (
            <img
              src={author.avatar_url}
              alt=""
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                e.currentTarget.nextElementSibling?.classList.remove("hidden");
              }}
            />
          ) : null}
          <div
            className={cn(
              "h-full w-full flex items-center justify-center text-muted-foreground text-sm font-medium absolute inset-0",
              author.avatar_url && "hidden",
            )}
          >
            {author.name[0]?.toUpperCase()}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm line-clamp-1">{author.name}</h4>
          <p className="text-xs text-muted-foreground">@{author.username}</p>
        </div>
      </div>

      {author.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
          {author.description}
        </p>
      )}

      {author.followers_count !== undefined && (
        <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
          <span>{formatFollowerCount(author.followers_count)} followers</span>
        </div>
      )}
    </div>
  );
}
