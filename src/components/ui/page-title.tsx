"use client";

import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface PageTitleProps {
  title: string;
  description: string;
  infoTooltip?: string;
}

export function PageTitle({ title, description, infoTooltip }: PageTitleProps) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold">{title}</h1>
        {infoTooltip && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground transition-colors mt-1"
                >
                  <Info className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p className="text-sm">{infoTooltip}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <p className="text-muted-foreground">{description}</p>
    </div>
  );
}
