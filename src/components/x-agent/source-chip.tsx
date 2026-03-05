"use client";

import { X, Link, File, Folder } from "lucide-react";
import { cn } from "@/lib/utils";

function getFaviconUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=16`;
  } catch {
    return "";
  }
}

interface SourceChipProps {
  type: "link" | "file" | "data-group";
  label: string;
  url?: string;
  platform?: string;
  onRemove?: () => void;
  className?: string;
}

export function SourceChip({ type, label, url, onRemove, className }: SourceChipProps) {
  const showFavicon = type === "link" && url;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-muted border",
        type === "data-group" && "border-primary/30 bg-primary/5",
        className,
      )}
    >
      {showFavicon ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={getFaviconUrl(url)}
          alt=""
          width={12}
          height={12}
          className="shrink-0 rounded-sm"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
      ) : type === "file" ? (
        <File className="h-3 w-3 shrink-0" />
      ) : type === "data-group" ? (
        <Folder className="h-3 w-3 shrink-0 text-primary" />
      ) : (
        <Link className="h-3 w-3 shrink-0" />
      )}
      <span className="truncate max-w-[200px]">{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20 transition-colors"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
