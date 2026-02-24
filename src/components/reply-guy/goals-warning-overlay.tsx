"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Settings, X } from "lucide-react";

interface GoalsCheckResponse {
  shouldWarn: boolean;
  dailyGoal?: number;
  currentPending?: number;
  minPostsPerFetch?: number;
  fetchesPerDay?: number;
  frequency?: string;
}

export function GoalsWarningOverlay() {
  const [data, setData] = useState<GoalsCheckResponse | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    checkGoals();
  }, []);

  const checkGoals = async () => {
    try {
      const res = await fetch("/api/user/goals-check");
      if (res.ok) {
        const result: GoalsCheckResponse = await res.json();
        setData(result);
      }
    } catch (error) {
      console.error("Failed to check goals:", error);
    }
  };

  const handleDismiss = async () => {
    setDismissed(true);
    try {
      await fetch("/api/user/goals-check", { method: "POST" });
    } catch {
      // silently fail
    }
  };

  if (!data?.shouldWarn || dismissed) return null;

  return (
    <>
      <div className="absolute inset-0 rounded-sm bg-background/70 z-10" />
      <div className="absolute inset-0 z-20 flex items-center justify-center">
        <div className="max-w-lg w-full p-6 bg-background border rounded-xl space-y-4 relative">
          <button
            onClick={handleDismiss}
            className="absolute top-3 right-3 p-1 rounded-md hover:bg-muted transition-colors cursor-pointer text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">
                Not enough posts to meet your daily goal
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                You have{" "}
                <span className="font-medium text-foreground">
                  {data.currentPending} pending{" "}
                  {data.currentPending === 1 ? "post" : "posts"}
                </span>{" "}
                but need at least{" "}
                <span className="font-medium text-foreground">
                  {data.minPostsPerFetch} per fetch
                </span>{" "}
                to hit your daily goal of{" "}
                <span className="font-medium text-foreground">
                  {data.dailyGoal} replies
                </span>
                .
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm space-y-2">
            <p className="font-medium text-amber-700 dark:text-amber-400">
              How to fix this:
            </p>
            <ul className="text-muted-foreground space-y-1 list-disc list-inside">
              <li>Add more content sources (communities, authors, keywords)</li>
              <li>Increase notification frequency for more fetch cycles</li>
              <li>Lower your daily reply goal to match available posts</li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="outline" onClick={handleDismiss}>
              Dismiss
            </Button>
            <Button
              onClick={() => {
                handleDismiss();
                window.location.href = "/content-sources";
              }}
            >
              <Settings className="h-4 w-4 mr-2" />
              Content Sources
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
