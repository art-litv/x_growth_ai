"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Info,
  BarChart3,
  FlaskConical,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlanName, PlanLimits } from "@/lib/plans/limits";

interface BillingPageClientProps {
  plan: PlanName;
  betaExpiresAt: string | null;
  limits: PlanLimits;
  usage: {
    authors: number;
    authorGroups: number;
    communities: number;
    topics: number;
    postsThisMonth: number;
  };
}

export function BillingPageClient({
  plan,
  betaExpiresAt,
  limits,
  usage,
}: BillingPageClientProps) {
  const now = new Date();

  // Beta expiration
  const betaExpiry = betaExpiresAt ? new Date(betaExpiresAt) : null;
  const isBetaExpired = betaExpiry ? now >= betaExpiry : false;
  const daysRemaining = betaExpiry
    ? Math.max(
        0,
        Math.ceil(
          (betaExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        ),
      )
    : 0;

  // Posts usage for main meter
  const postsPercentage =
    limits.maxPostsPerMonth > 0
      ? Math.min((usage.postsThisMonth / limits.maxPostsPerMonth) * 100, 100)
      : 0;

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Open Beta</h1>
        <p className="text-muted-foreground mt-1">
          Your current plan and usage overview.
        </p>
      </div>

      {/* Current Plan Card */}
      <Card>
        <CardContent className="px-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              {isBetaExpired ? (
                <Badge
                  variant="outline"
                  className="text-xs text-destructive border-destructive/30"
                >
                  Expired
                </Badge>
              ) : (
                <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30 text-xs">
                  Open Beta
                </Badge>
              )}
              <div className="flex items-end gap-2">
                <div className="flex items-center gap-2.5">
                  <FlaskConical className="h-5 w-5 text-violet-500" />
                  <h2 className="text-2xl font-bold tracking-tight">
                    Open Beta
                  </h2>
                </div>
                <span className="text-sm text-muted-foreground pb-[2px]">
                  Plan
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {isBetaExpired
                  ? "Your Open Beta trial has ended."
                  : "You have full access to all features during the Open Beta period."}
              </p>
            </div>
          </div>

          {/* Expiration info */}
          {betaExpiry && (
            <div className="border-t border-border pt-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  {isBetaExpired ? (
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                  ) : (
                    <Clock className="h-4 w-4" />
                  )}
                  {isBetaExpired ? "Expired on" : "Expires on"}
                </span>
                <span
                  className={cn(
                    "font-medium",
                    isBetaExpired && "text-destructive",
                  )}
                >
                  {betaExpiry.toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                  {!isBetaExpired && (
                    <span className="text-muted-foreground font-normal ml-1.5">
                      ({daysRemaining} {daysRemaining === 1 ? "day" : "days"}{" "}
                      left)
                    </span>
                  )}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Usage Card */}
      <Card>
        <CardContent className="px-6 pt-1 space-y-4">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-muted-foreground" />
            <h3 className="font-semibold">Usage</h3>
          </div>

          {/* Main progress bar — posts */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Posts this month</span>
              <span className="font-medium">
                <span
                  className={cn(
                    postsPercentage >= 100
                      ? "text-destructive"
                      : postsPercentage >= 80
                        ? "text-amber-500"
                        : "",
                  )}
                >
                  {usage.postsThisMonth}
                </span>
                <span className="text-muted-foreground font-normal">
                  {" "}
                  / {limits.maxPostsPerMonth}
                </span>
              </span>
            </div>
            <div className="h-2.5 bg-secondary rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  postsPercentage >= 100
                    ? "bg-destructive"
                    : postsPercentage >= 80
                      ? "bg-amber-500"
                      : "bg-primary",
                )}
                style={{ width: `${Math.max(postsPercentage, 1)}%` }}
              />
            </div>
            {postsPercentage >= 80 && (
              <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                <Info className="h-4 w-4" />
                {postsPercentage >= 100
                  ? "You've reached your monthly post limit."
                  : `${Math.round(postsPercentage)}% of your monthly posts used.`}
              </p>
            )}
          </div>

          {/* Individual meters */}
          <div className="grid grid-cols-4 gap-5 pt-4 border-t border-border">
            <MiniMeter
              label="Authors"
              current={usage.authors}
              max={limits.maxAuthors}
            />
            <MiniMeter
              label="Author Groups"
              current={usage.authorGroups}
              max={limits.maxAuthorGroups}
            />
            <MiniMeter
              label="Communities"
              current={usage.communities}
              max={limits.maxCommunities}
            />
            <MiniMeter
              label="Topics"
              current={usage.topics}
              max={limits.maxTopics}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MiniMeter({
  label,
  current,
  max,
}: {
  label: string;
  current: number;
  max: number;
}) {
  const percentage = max > 0 ? Math.min((current / max) * 100, 100) : 0;
  const isNearLimit = percentage >= 80;
  const isAtLimit = percentage >= 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <div className="text-sm font-semibold">
        <span
          className={cn(
            isAtLimit
              ? "text-destructive"
              : isNearLimit
                ? "text-amber-500"
                : "",
          )}
        >
          {current}
        </span>
        <span className="text-muted-foreground font-normal"> / {max}</span>
      </div>
      <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            isAtLimit
              ? "bg-destructive"
              : isNearLimit
                ? "bg-amber-500"
                : "bg-primary",
          )}
          style={{ width: `${Math.max(percentage, 2)}%` }}
        />
      </div>
    </div>
  );
}
