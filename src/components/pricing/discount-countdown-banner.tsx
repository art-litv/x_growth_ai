"use client";

import { useEffect, useState } from "react";
import { Tag } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "pricing_promo_deadline";
const DURATION_MS = 30 * 60 * 1000;

function getDeadline(): number {
  if (typeof window === "undefined") return Date.now() + DURATION_MS;
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!Number.isNaN(parsed) && parsed > Date.now()) {
        return parsed;
      }
    }
    const next = Date.now() + DURATION_MS;
    window.sessionStorage.setItem(STORAGE_KEY, String(next));
    return next;
  } catch {
    return Date.now() + DURATION_MS;
  }
}

export function DiscountCountdownBanner({ className }: { className?: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const deadline = getDeadline();
    const tick = () => setRemaining(deadline - Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (remaining === null) return null;

  return (
    <div
      className={cn(
        "w-full bg-gradient-to-r from-primary/15 via-primary/10 to-primary/15 border-y border-primary/30",
        className,
      )}
    >
      <div className="max-w-6xl mx-auto px-6 py-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-sm">
        <div className="flex items-center gap-2 text-foreground font-semibold">
          <Tag className="h-4 w-4 text-primary" />
          <span>
            Limited offer: <span className="text-primary">25% off monthly</span>{" "}
            &middot; <span className="text-primary">35% off annual</span>
          </span>
        </div>
      </div>
    </div>
  );
}
