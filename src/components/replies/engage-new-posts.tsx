"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Zap } from "lucide-react";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface EngageNewPostsProps {
  dailyFetchesRemaining: number;
  dailyFetchLimit: number;
}

interface LogMessage {
  id: number;
  text: string;
}

export function EngageNewPosts({
  dailyFetchesRemaining: initialRemaining,
  dailyFetchLimit,
}: EngageNewPostsProps) {
  const router = useRouter();
  const [isFetching, setIsFetching] = useState(false);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [remaining, setRemaining] = useState(initialRemaining);
  let logId = 0;

  const addLog = useCallback((text: string) => {
    setLogs((prev) => [...prev, { id: logId++, text }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFetch = async () => {
    if (isFetching || remaining <= 0) return;

    setIsFetching(true);
    setLogs([]);

    try {
      const response = await fetch("/api/queue/fetch-posts", {
        method: "POST",
      });

      if (response.status === 429) {
        setRemaining(0);
        addLog("Daily fetch limit reached.");
        setIsFetching(false);
        return;
      }

      if (!response.ok || !response.body) {
        addLog("Failed to fetch posts. Please try again.");
        setIsFetching(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));

            switch (event.type) {
              case "source_start":
                addLog(`Retrieving data from "${event.sourceName}"...`);
                break;
              case "entity_start":
                addLog(`Fetching posts from "${event.entityName}"...`);
                break;
              case "entity_complete":
                if (event.postsCount > 0) {
                  addLog(
                    `Fetched ${event.postsCount} posts from "${event.entityName}"`,
                  );
                }
                break;
              case "source_complete":
                if (event.totalPosts > 0) {
                  addLog(
                    `Successfully fetched ${event.totalPosts} posts from "${event.sourceName}"`,
                  );
                }
                break;
              case "complete":
                if (typeof event.remaining === "number") {
                  setRemaining(event.remaining);
                }
                if (event.totalPosts > 0) {
                  addLog(`Done! Found ${event.totalPosts} new posts.`);
                } else {
                  addLog("No new posts found right now.");
                }
                setTimeout(() => router.refresh(), 500);
                break;
              case "error":
                addLog("An error occurred while fetching posts.");
                break;
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    } catch {
      addLog("Connection failed. Please try again.");
    } finally {
      setIsFetching(false);
    }
  };

  const usedFetches = dailyFetchLimit - remaining;
  const progressPercent =
    dailyFetchLimit > 0 ? (usedFetches / dailyFetchLimit) * 100 : 100;

  return (
    <Card>
      <CardContent className="py-10 space-y-6">
        <div className="flex flex-col items-center text-center space-y-4">
          <Button
            size="lg"
            onClick={handleFetch}
            disabled={isFetching || remaining <= 0}
            className="gap-2"
          >
            {isFetching ? (
              <OrbitLoader className="h-4 w-4" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            {isFetching
              ? "Fetching posts..."
              : remaining <= 0
                ? "No fetches remaining"
                : "Engage with new posts"}
          </Button>

          <div className="w-full max-w-xs space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Fetches today</span>
              <span>
                {usedFetches} / {dailyFetchLimit}
              </span>
            </div>
            <Progress value={progressPercent} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {remaining} remaining today
            </p>
          </div>
        </div>

        {logs.length > 0 && (
          <div className="bg-muted/50 rounded-lg p-4 max-h-48 overflow-y-auto space-y-1">
            {logs.map((log) => (
              <p key={log.id} className="text-sm text-muted-foreground">
                {log.text}
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
