"use client";

import type { ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface FeatureLimitedTooltipProps {
  disabled: boolean;
  content: ReactNode;
  className?: string;
  children: ReactNode;
}

export function FeatureLimitedTooltip({
  disabled,
  content,
  className,
  children,
}: FeatureLimitedTooltipProps) {
  if (!disabled) {
    return <>{children}</>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("inline-flex", className)}>{children}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{content}</TooltipContent>
    </Tooltip>
  );
}
